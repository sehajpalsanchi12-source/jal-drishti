import Papa from "papaparse";
export type WaterRow = Record<string, number | string | null>;
export type ColumnSummary = {name:string;present:number;missing:number;missingPct:number;mean:number|null;min:number|null;max:number|null};
export type MetricSet = {accuracy:number;precision:number;recall:number;f1:number;specificity:number;tp:number;tn:number;fp:number;fn:number};
export type Experiment = {
    trainingMetrics?: MetricSet;
    commonMetrics?: MetricSet;
    lossHistory?: number[];
    method:string;evaluated:number;metrics:MetricSet|null;note:string};
const aliases:Record<string,string[]>={ph:["ph","p_h"],hardness:["hardness","total_hardness"],solids:["solids","tds","total_dissolved_solids"],chloramines:["chloramines"],sulfate:["sulfate","sulphate"],conductivity:["conductivity","electrical_conductivity","ec"],organic_carbon:["organic_carbon","organiccarbon","toc"],trihalomethanes:["trihalomethanes","thm"],turbidity:["turbidity"],potability:["potability","label","target","safe","is_potable"]};
const num=(v:unknown):number|null=>{if(v===null||v===undefined||String(v).trim()==="")return null;const n=Number(String(v).replace(/,/g,""));return Number.isFinite(n)?n:null};

export function parseWaterCsv(text:string){
  const errors:string[]=[];
  const warnings:string[]=[];

  const parsed=Papa.parse<string[]>(
    text.replace(/^\uFEFF/,""),
    {
      delimiter:",",
      skipEmptyLines:"greedy"
    }
  );

  const reject=(messages:string[])=>({
    rows:[] as WaterRow[],
    headers:[] as string[],
    errors:messages.slice(0,30),
    rejected:true
  });

  if(parsed.errors.length){
    return reject(parsed.errors.map(e=>
      "CSV structure error: "+e.message
    ));
  }

  if(parsed.data.length<2){
    return reject(["CSV needs headers and data records."]);
  }

  const headers=parsed.data[0].map(h=>h.trim());
  const normalized=headers.map(h=>
    h.toLowerCase().replace(/[^a-z0-9]/g,"")
  );

  if(headers.some(h=>!h)){
    return reject(["Empty column names are not allowed."]);
  }

  if(new Set(normalized).size!==headers.length){
    return reject(["Duplicate column names detected."]);
  }

  if(headers.some(h=>
    ["__proto__","constructor","prototype"].includes(h)
  )){
    return reject(["Unsupported column name detected."]);
  }

  const columns=resolveColumns(headers);
  const numeric=new Map<string,string>();

  for(const [key,col] of Object.entries(columns)){
    numeric.set(col,key);
  }

  const parameters=[
    "ph","hardness","solids","chloramines",
    "sulfate","conductivity","organiccarbon",
    "trihalomethanes","turbidity","fluoride",
    "nitrate","arsenic","chloride","iron","tds"
  ];

  headers.forEach((h,i)=>{
    const name=normalized[i];

    for(const parameter of parameters){
      if(
        name===parameter ||
        name===parameter+"mgl" ||
        name===parameter+"ntu" ||
        name===parameter+"ppm"
      ){
        if(!numeric.has(h))numeric.set(h,parameter);
      }
    }
  });

  const rows:WaterRow[]=[];
  const seen=new Set<string>();
  let duplicates=0;
  let invalidRows=0;
  let missingMeasurements=0;

  parsed.data.slice(1).forEach((cells,i)=>{
    const record=i+2;

    if(cells.length!==headers.length){
      errors.push(
        `Record ${record}: expected ${headers.length} columns, found ${cells.length}.`
      );
      invalidRows++;
      return;
    }

    const row:WaterRow={};
    let invalid=false;

    headers.forEach((h,j)=>{
      const raw=String(cells[j]??"").trim();
      const key=numeric.get(h);

      if(raw===""){
        row[h]=null;
        if(key&&key!=="potability")missingMeasurements++;
        return;
      }

      if(!key){
        row[h]=num(raw)??raw;
        return;
      }

      const validNumber=/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw);
      const value=Number(raw);

      if(!validNumber||!Number.isFinite(value)){
        errors.push(
          `Record ${record}: ${h} must be numerical.`
        );
        invalid=true;
        return;
      }

      if(key==="potability"){
        if(value!==0&&value!==1){
          errors.push(
            `Record ${record}: potability must be 0 or 1.`
          );
          invalid=true;
        }
      }else if(value<0||(key==="ph"&&value>14)){
        errors.push(
          `Record ${record}: invalid ${h} value (${value}).`
        );
        invalid=true;
      }

      row[h]=value;
    });

    if(invalid){
      invalidRows++;
      return;
    }

    const signature=JSON.stringify(
      headers.map(h=>row[h])
    );

    if(seen.has(signature))duplicates++;
    seen.add(signature);
    rows.push(row);
  });

  if(invalidRows){
    return reject([
      `Import rejected: ${invalidRows} invalid records. Previous dataset preserved.`,
      ...errors
    ]);
  }

  if(!rows.length){
    return reject(["No usable records found."]);
  }

  if(duplicates){
    warnings.push(
      `${duplicates} duplicate records detected. Retained for review; duplicates may bias model evaluation.`
    );
  }

  if(missingMeasurements){
    warnings.push(
      `${missingMeasurements} missing measurements accepted for incomplete-data analysis.`
    );
  }

  if(!columns.potability){
    warnings.push(
      "No potability labels found. Supervised ML training requires labelled records."
    );
  }

  return {
    rows,
    headers,
    errors:warnings,
    rejected:false
  };
}

export function resolveColumns(headers:string[]){const found:Record<string,string>={};for(const [key,alts]of Object.entries(aliases)){const col=headers.find(h=>alts.some(a=>a.replace(/[^a-z0-9]/g,"")===h.toLowerCase().replace(/[^a-z0-9]/g,"")));if(col)found[key]=col}return found}
export function summarize(rows:WaterRow[],headers:string[]):ColumnSummary[]{return headers.map(name=>{const vals=rows.map(r=>num(r[name])).filter((v):v is number=>v!==null);const missing=rows.filter(r=>
      r[name]===null ||
      r[name]===undefined ||
      String(r[name]).trim()===""
    ).length;return{name,present:rows.length-missing,missing,missingPct:rows.length?missing/rows.length*100:0,mean:vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:null,min:vals.length?Math.min(...vals):null,max:vals.length?Math.max(...vals):null}})}

export function assessRows(
  rows:WaterRow[],
  headers:string[]
){
  const c=resolveColumns(headers);

  const normalize=(v:string)=>
    v.toLowerCase().replace(/[^a-z0-9]/g,"");

  const rules=[
    {key:"ph",unit:"",lo:6.5,hi:8.5},
    {key:"turbidity",unit:"ntu",lo:0,hi:5},
    {key:"hardness",unit:"mgl",lo:0,hi:200},
    {key:"solids",unit:"mgl",lo:0,hi:500},
    {key:"sulfate",unit:"mgl",lo:0,hi:200},
    {key:"fluoride",unit:"mgl",lo:0,hi:1.5},
    {key:"nitrate",unit:"mgl",lo:0,hi:45},
    {key:"arsenic",unit:"mgl",lo:0,hi:0.01},
    {key:"chloride",unit:"mgl",lo:0,hi:250},
    {key:"iron",unit:"mgl",lo:0,hi:0.3}
  ];

  return rows.map((r,index)=>{
    const violations:string[]=[];
    const warnings:string[]=[];
    let tested=0;

    for(const rule of rules){
      const explicit=headers.find(h=>
        normalize(h)===rule.key+rule.unit ||
        (rule.key==="solids" &&
          normalize(h)==="tdsmgl")
      );

      const col=explicit || c[rule.key] ||
        headers.find(h=>normalize(h)===rule.key);

      if(!col){
        warnings.push(rule.key+": measurement missing");
        continue;
      }

      const value=num(r[col]);

      if(value===null){
        warnings.push(col+": missing or invalid");
        continue;
      }

      if(value<0 ||
        (rule.key==="ph" && value>14)){
        warnings.push(col+": invalid measurement");
        continue;
      }

      if(rule.unit && !explicit){
        warnings.push(col+": units require verification");
        continue;
      }

      tested++;

      if(value<rule.lo || value>rule.hi){
        violations.push(
          col+" outside configured screening range ("+
          rule.lo+" - "+rule.hi+")"
        );
      }
    }

    return {
      index:index+1,
      status:violations.length
        ?"UNSAFE"
        :tested===rules.length && warnings.length===0
          ?"SCREENING-PASS"
          :"INDETERMINATE",
      tested,
      violations,
      warnings
    };
  });
}

const sigmoid=(z:number)=>1/(1+Math.exp(-Math.max(-30,Math.min(30,z))));


function fit(x: number[][], y: number[]) {
  const rawMeans = x[0].map((_,j)=>
    x.reduce((sum,r)=>sum+r[j],0)/x.length
  );

  const rawScales = rawMeans.map((m,j)=>
    Math.sqrt(
      x.reduce((sum,r)=>sum+(r[j]-m)**2,0)/x.length
    ) || 1
  );

  const expand = (r:number[])=>{
    const z = r.map((v,j)=>
      (v-rawMeans[j])/rawScales[j]
    );

    return [...z,...z.map(v=>v*v)];
  };

  const model = fitWeighted(x.map(expand),y);

  return {
    ...model,
    rawMeans,
    rawScales,
    predict:(r:number[])=>model.predict(expand(r))
  };
}

function fitWeighted(x: number[][], y: number[]) {

  const n = x.length;
  const p = x[0]?.length || 0;

  const means = Array.from({length:p}, (_,j) =>
    x.reduce((s,r)=>s+r[j],0)/n
  );

  const scales = means.map((m,j) =>
    Math.sqrt(
      x.reduce((s,r)=>s+(r[j]-m)**2,0)/n
    ) || 1
  );

  const X = x.map(r =>
    r.map((v,j)=>(v-means[j])/scales[j])
  );

  const positives = y.filter(v=>v===1).length;
  const negatives = n-positives;

  const positiveWeight = n/(2*Math.max(1,positives));
  const negativeWeight = n/(2*Math.max(1,negatives));

  const w = Array(p+1).fill(0);
  const lossHistory: number[] = [];

  const learningRate = 0.05;
  const regularization = 0.001;

  for(let epoch=0; epoch<500; epoch++){
    const g = Array(p+1).fill(0);
    let loss = 0;

    X.forEach((r,i)=>{
      const z = w[0]+r.reduce(
        (s,v,j)=>s+w[j+1]*v,0
      );

      const probability = sigmoid(z);
      const weight = y[i]===1
        ?positiveWeight:negativeWeight;

      const error = (probability-y[i])*weight;

      g[0] += error;

      r.forEach((v,j)=>{
        g[j+1] += error*v;
      });

      loss -= weight*(
        y[i]*Math.log(Math.max(probability,1e-12))+
        (1-y[i])*Math.log(
          Math.max(1-probability,1e-12)
        )
      );
    });

    w.forEach((_,j)=>{
      const penalty = j===0
        ?0:regularization*w[j];

      w[j] -= learningRate*(g[j]/n+penalty);
    });

    if(epoch%10===0){
      lossHistory.push(loss/n);
    }
  }

  return {
    weights:w,
    means,
    scales,
    lossHistory,
    predict:(r:number[])=>sigmoid(
      w[0]+r.reduce(
        (s,v,j)=>s+w[j+1]*(v-means[j])/scales[j],0
      )
    )
  };
}

function metrics(y:number[],p:number[]):MetricSet{let tp=0,tn=0,fp=0,fn=0;y.forEach((v,i)=>{if(v===1&&p[i]===1)tp++;else if(v===0&&p[i]===0)tn++;else if(v===0)fp++;else fn++});const precision=tp/(tp+fp)||0,recall=tp/(tp+fn)||0;return{accuracy:(tp+tn)/(y.length||1),precision,recall,f1:2*precision*recall/(precision+recall||1),specificity:tn/(tn+fp)||0,tp,tn,fp,fn}}

export function runBenchmark(
  rows: WaterRow[],
  headers: string[],
  seed = 42, fold = -1
) {
  const c = resolveColumns(headers);
  const label = c.potability;

  const features = Object.keys(c)
    .filter(k => k !== "potability")
    .map(k => c[k]);

  const empty = (message: string) => ({
    experiments: [] as Experiment[],
    featureColumns: features,
    labelNote: message,
    curve: [] as {
      missingPct: number;
      recall: number | null;
    }[]
  });

  if (!label || features.length < 2)
    return empty("Binary labels and numeric features required.");

  const usable = rows.flatMap(r => {
    const value = num(r[label]);
    return value === 0 || value === 1
      ? [{r, y: value === 0 ? 1 : 0}]
      : [];
  });

  if (usable.length < 30)
    return empty("At least 30 labelled samples required.");

  let state = seed >>> 0;

  const rand = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };

  function shuffle<T>(a: T[]) {
    const result = [...a];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  const unsafe = shuffle(usable.filter(o => o.y === 1));
  const safe = shuffle(usable.filter(o => o.y === 0));

  if (unsafe.length < 5 || safe.length < 5)
    return empty("Both classes need at least five records.");

  const u = Math.floor(unsafe.length * .8);
  const v = Math.floor(safe.length * .8);


  const train = fold < 0
    ? shuffle([...unsafe.slice(0,u),...safe.slice(0,v)])
    : shuffle([
        ...unsafe.filter((_,i)=>i%5!==fold),
        ...safe.filter((_,i)=>i%5!==fold)
      ]);

  const test = fold < 0
    ? shuffle([...unsafe.slice(u),...safe.slice(v)])
    : shuffle([
        ...unsafe.filter((_,i)=>i%5===fold),
        ...safe.filter((_,i)=>i%5===fold)
      ]);

  const observed = features.map(f =>
    train.map(o => num(o.r[f]))
      .filter((x): x is number => x !== null)
      .sort((a,b) => a-b)
  );

  const mean = observed.map(a =>
    a.length ? a.reduce((s,x)=>s+x,0)/a.length : 0
  );

  const median = observed.map(a =>
    !a.length ? 0 :
    a.length % 2 ? a[Math.floor(a.length/2)] :
    (a[a.length/2-1]+a[a.length/2])/2
  );

  const methods = [
    "Complete-case baseline",
    "Mean imputation",
    "Median imputation",
    "Median + missing indicators"
  ];

  const encode = (r: WaterRow, method: string) => {
    const values = features.map(f => num(r[f]));
    const fill = method === "Mean imputation"
      ? mean : median;

    const x = values.map((v,j)=>v ?? fill[j]);

    return method === "Median + missing indicators"
      ? [...x,...values.map(v=>v===null?1:0)]
      : x;
  };

  const complete = (o: typeof train[number]) =>
    features.every(f=>num(o.r[f])!==null);

  const experiments: Experiment[] = [];

  for (const method of methods) {
    const baseline = method === "Complete-case baseline";

    const tr = baseline ? train.filter(complete) : train;
    const te = baseline ? test.filter(complete) : test;

    if (
      tr.length < 15 ||
      te.length < 5 ||
      new Set(tr.map(o=>o.y)).size < 2 ||
      new Set(te.map(o=>o.y)).size < 2
    ) {
      experiments.push({
        method,
        evaluated: te.length,
        metrics: null,
        note: "Insufficient usable records from both classes."
      });
      continue;
    }

    const model = fit(
      tr.map(o=>encode(o.r,method)),
      tr.map(o=>o.y)
    );

    const predictions = te.map(o=>
      model.predict(encode(o.r,method))>=.5?1:0
    );

    experiments.push({
      method,
      evaluated: te.length,
      metrics: metrics(te.map(o=>o.y),predictions),
      trainingMetrics: metrics(
        tr.map(o=>o.y),
        tr.map(o=>model.predict(
          encode(o.r,method)
        )>=.5?1:0)
      ),
      commonMetrics: metrics(
        test.filter(complete).map(o=>o.y),
        test.filter(complete).map(o=>
          model.predict(encode(o.r,method))>=.5?1:0
        )
      ),
      lossHistory: model.lossHistory,

      note: "Unsafe is the positive class. Evaluated "+
        te.length+" of "+test.length+" test samples."
    });
  }

  const method = "Median + missing indicators";

  const model = fit(
    train.map(o=>encode(o.r,method)),
    train.map(o=>o.y)
  );

  const masks = test.map(() =>
    features.map(()=>rand())
  );

  const curve = [0,10,20,30,40,50].map(pct=>{
    const predictions = test.map((o,i)=>{
      const masked: WaterRow = {...o.r};

      features.forEach((f,j)=>{
        if(masks[i][j]<pct/100)
          masked[f]=null;
      });

      return model.predict(encode(masked,method))>=.5?1:0;
    });

    return {
      missingPct:pct,
      recall:metrics(test.map(o=>o.y),predictions).recall,
      specificity:metrics(test.map(o=>o.y),predictions).specificity,
      balancedAccuracy:(
        metrics(test.map(o=>o.y),predictions).recall+
        metrics(test.map(o=>o.y),predictions).specificity
      )/2
    };
  });

  return {
    experiments,
    featureColumns:features,
    labelColumn:label,
    labelNote:
      "Stratified 80/20 holdout. Assumes 0 = unsafe, 1 = potable. "+
      "Imputation fitted only on training records. "+
      "Complete-case coverage may differ. "+
      "Synthetic labels are not independent validation.",
    curve
  };
}

export function nextTestAdvice(rows:WaterRow[],headers:string[]){const c=resolveColumns(headers);return["ph","turbidity","hardness","solids","sulfate","chloramines","conductivity","organic_carbon","trihalomethanes"].map(k=>c[k]?{parameter:c[k],missing:rows.filter(r=>num(r[c[k]])===null).length}:null).filter((x):x is {parameter:string;missing:number}=>!!x&&x.missing>0).map(x=>({...x,missingPct:rows.length?x.missing/rows.length*100:0})).sort((a,b)=>b.missingPct-a.missingPct).slice(0,5)}


export type SavedPredictor = {
  version: number;
  features: string[];
  trainingSamples: number;
  medians: number[];
  rawMeans: number[];
  rawScales: number[];
  means: number[];
  scales: number[];
  weights: number[];
  trainedAt: string;
};

export function restorePredictor(saved: SavedPredictor) {
  const {features,medians}=saved;
  const n=features.length;

  const valid=(a:number[],length:number)=>
    Array.isArray(a)&&a.length===length&&
    a.every(Number.isFinite);

  if(saved.version!==1 || n<2 ||
    !valid(medians,n) ||
    !valid(saved.rawMeans,n*2) ||
    !valid(saved.rawScales,n*2) ||
    !valid(saved.means,n*4) ||
    !valid(saved.scales,n*4) ||
    !valid(saved.weights,n*4+1) ||
    saved.rawScales.some(v=>v<=0) ||
    saved.scales.some(v=>v<=0))
      return null;

  return {
    features,
    trainingSamples:saved.trainingSamples,
    saved,

    predict:(r:WaterRow)=>{
      const values=features.map(f=>num(r[f]));
      const observed=values.filter(v=>v!==null).length;

      if(observed<2)return null;

      const encoded=[
        ...values.map((v,i)=>v??medians[i]),
        ...values.map(v=>v===null?1:0)
      ];

      const z=encoded.map((v,i)=>
        (v-saved.rawMeans[i])/saved.rawScales[i]
      );

      const expanded=[...z,...z.map(v=>v*v)];

      const score=saved.weights[0]+expanded.reduce(
        (sum,v,i)=>sum+saved.weights[i+1]*
        (v-saved.means[i])/saved.scales[i],0
      );

      if(!Number.isFinite(score))return null;

      const probability=sigmoid(score);

      return {
        probability,
        observed,
        missing:features.filter(f=>num(r[f])===null),
        classification:probability>=.5
          ?"POTENTIALLY UNSAFE"
          :"LOWER MODEL-ESTIMATED RISK"
      };
    }
  };
}

export function createPredictor(
  rows:WaterRow[],
  headers:string[]
){
  const c=resolveColumns(headers);
  const label=c.potability;

  if(!label)return null;

  const train=rows.flatMap(r=>{
    const y=num(r[label]);
    return y===0||y===1
      ?[{r,y:y===0?1:0}]:[];
  });

  if(train.length<30 ||
    train.filter(o=>o.y===1).length<5 ||
    train.filter(o=>o.y===0).length<5)
      return null;

  const features=Object.keys(c)
    .filter(k=>k!=="potability")
    .map(k=>c[k])
    .filter(f=>train.some(o=>num(o.r[f])!==null));

  if(features.length<2)return null;

  const medians=features.map(f=>{
    const values=train.map(o=>num(o.r[f]))
      .filter((v):v is number=>v!==null)
      .sort((a,b)=>a-b);

    const mid=Math.floor(values.length/2);

    return values.length%2
      ?values[mid]
      :(values[mid-1]+values[mid])/2;
  });

  const encode=(r:WaterRow)=>{
    const values=features.map(f=>num(r[f]));
    return [
      ...values.map((v,i)=>v??medians[i]),
      ...values.map(v=>v===null?1:0)
    ];
  };

  const model=fit(
    train.map(o=>encode(o.r)),
    train.map(o=>o.y)
  );

  return restorePredictor({
    version:1,
    features,
    trainingSamples:train.length,
    medians,
    rawMeans:model.rawMeans,
    rawScales:model.rawScales,
    means:model.means,
    scales:model.scales,
    weights:model.weights,
    trainedAt:new Date().toISOString()
  });
}
