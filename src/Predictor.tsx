import {useState,useMemo} from "react";
import {BrainCircuit,Download,RotateCcw}
from "lucide-react";
import {
  createPredictor,restorePredictor,type WaterRow
} from "./waterAnalysis";
import styles from "./App.module.css";

type Model=NonNullable<ReturnType<typeof createPredictor>>;
type Result=NonNullable<ReturnType<Model["predict"]>>;


function datasetFingerprint(rows:WaterRow[],headers:string[]){
  const text=JSON.stringify([headers,rows]);
  let a=2166136261,b=5381;

  for(let i=0;i<text.length;i++){
    a=Math.imul(a^text.charCodeAt(i),16777619);
    b=Math.imul(b,33)^text.charCodeAt(i);
  }

  return `${rows.length}-${text.length}-${a>>>0}-${b>>>0}`;
}

export default function Predictor(
  props:{rows:WaterRow[];headers:string[]}
){
  const fingerprint=useMemo(
    ()=>datasetFingerprint(props.rows,props.headers),
    [props.rows,props.headers]
  );

  return <PredictorWorkspace
    key={fingerprint}
    {...props}
    fingerprint={fingerprint}
  />;
}

function PredictorWorkspace({
  rows,headers,fingerprint
}:{rows:WaterRow[];headers:string[];fingerprint:string}){

  
const storageKey="jd-trained-model-v1";

const [model,setModel]=useState<Model|null>(()=>{
  try{
    const raw=localStorage.getItem(storageKey);
    if(!raw)return null;

    const cached=JSON.parse(raw);

    if(cached.fingerprint!==fingerprint)
      return null;

    return restorePredictor(cached.model);
  }catch{
    return null;
  }
});

  const [values,setValues]=useState<WaterRow>({});
  const [result,setResult]=useState<Result|null>(null);
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);

  const train=()=>{
    setBusy(true);
    setResult(null);

    setTimeout(()=>{
      try{
        const trained=createPredictor(rows,headers);

        setModel(trained);

        if(trained){
          try{
            localStorage.setItem(
              storageKey,
              JSON.stringify({
                fingerprint,
                model:trained.saved
              })
            );
            setNotice("Model trained and saved successfully.");
          }catch{
            setNotice("Model trained, but browser storage failed.");
          }
        }else{
          setNotice("Import a valid dataset containing both classes.");
        }
      }catch{
        setNotice("Model training failed.");
      }finally{
        setBusy(false);
      }
    },50);
  };

  const predict=()=>{
    if(!model)return;


    const invalid=model.features.filter(f=>{
      const raw=values[f];

      if(raw===null || raw===undefined ||
        String(raw).trim()==="")return false;

      const v=Number(raw);
      const name=f.toLowerCase().replace(/[^a-z0-9]/g,"");

      return !Number.isFinite(v) ||
        v<0 ||
        ((name==="ph") && v>14);
    });

    if(invalid.length){
      setResult(null);
      setNotice(
        "Invalid measurements: "+invalid.join(", ")+
        ". Enter non-negative finite values and pH between 0 and 14."
      );
      return;
    }

    const prediction=model.predict(values);
    setResult(prediction);

    setNotice(prediction?"Prediction generated.":
      "Enter at least two valid measurements.");
  };


  const recommendations=useMemo(()=>{
    if(!model || !result)return [];

    return result.missing.map(f=>{
      const observations=rows.flatMap(r=>{
        const raw=r[f];
        if(raw===null || raw===undefined ||
          String(raw).trim()==="")return [];

        const v=Number(raw);
        return Number.isFinite(v)&&v>=0?[v]:[];
      }).sort((a,b)=>a-b);

      if(observations.length<10)
        return {feature:f,impact:null};

      const scenarios=[.1,.25,.5,.75,.9].map(q=>
        observations[Math.floor(
          q*(observations.length-1)
        )]
      );

      const scores=scenarios.flatMap(v=>{
        const prediction=model.predict({
          ...values,[f]:v
        });
        return prediction?[prediction.probability]:[];
      });

      const impact=scores.length
        ?(Math.max(...scores)-Math.min(...scores))*100
        :null;

      return {feature:f,impact};
    }).sort((a,b)=>(b.impact??-1)-(a.impact??-1));

  },[model,result,rows,values]);


  type HistoryRecord={
    id:string;
    date:string;
    dataset:string;
    measurements:WaterRow;
    risk:number;
    classification:string;
    missing:string[];
    recommendations:{feature:string;impact:number|null}[];
  };

  const [history,setHistory]=useState<HistoryRecord[]>(()=>{
    try{
      const data=JSON.parse(
        localStorage.getItem("jd-prediction-history")||"[]"
      );
      return Array.isArray(data)?data:[];
    }catch{
      return [];
    }
  });

  const [historyNotice,setHistoryNotice]=useState("");

  const updateHistory=(next:HistoryRecord[])=>{
    try{
      localStorage.setItem(
        "jd-prediction-history",JSON.stringify(next)
      );
      setHistory(next);
      return true;
    }catch{
      setHistoryNotice("Unable to save browser history.");
      return false;
    }
  };

  const savePrediction=()=>{
    if(!result || !model)return;

    const record:HistoryRecord={
      id:crypto.randomUUID(),
      date:new Date().toISOString(),
      dataset:fingerprint,
      measurements:{...values},
      risk:result.probability*100,
      classification:result.classification,
      missing:[...result.missing],
      recommendations:recommendations.map(r=>({...r}))
    };

    if(updateHistory([record,...history])){
      setHistoryNotice("Sample saved successfully.");
    }
  };


  const exportHistory=()=>{
    const features=Array.from(new Set([
      ...(model?.features??[]),
      ...history.flatMap(r=>Object.keys(r.measurements))
    ]));

    const quote=(v:unknown)=>{
      let value=String(v??"");
      if(typeof v==="string" && /^[=+@\-\t\r]/.test(value)){
        value="'"+value;
      }
      return '"'+value.replace(/"/g,'""')+'"';
    };

    const headers=[
      "Sample ID",
      "Date",
      "Dataset ID",
      ...features,
      "Unsafe Risk Score (%)",
      "Classification",
      "Missing Parameters",
      "Recommended Tests",
      "Estimated Score Variation (pp)"
    ];

    const records=history.map(r=>[
      r.id,
      new Date(r.date).toLocaleString(),
      r.dataset,
      ...features.map(f=>r.measurements[f]??""),
      Number(r.risk.toFixed(1)),
      r.classification,
      r.missing.join("; "),
      r.recommendations.map(t=>t.feature).join("; "),
      r.recommendations.map(t=>
        t.feature+": "+
        (t.impact===null?"Unavailable":t.impact.toFixed(2))
      ).join("; ")
    ]);

    const csv=[headers,...records]
      .map(row=>row.map(quote).join(","))
      .join("\r\n");

    const blob=new Blob(
      ["\uFEFF",csv],
      {type:"text/csv;charset=utf-8;"}
    );

    const url=URL.createObjectURL(blob);
    const a=document.createElement("a");
    a.href=url;
    a.download="JAL-DRISHTI-Prediction-History.csv";
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };

  const download=()=>{
    if(!result||!model)return;

    const report=[
      "JAL-DRISHTI | AI PREDICTION REPORT",
      "Generated: "+new Date().toLocaleString(),
      "Model: Class-weighted quadratic logistic regression",
      "Strategy: Median + missing indicators",
      "Training records: "+model.trainingSamples,
      "",
      "INPUT MEASUREMENTS",
      ...model.features.map(f=>
        f+": "+(values[f]??"Missing")),
      "",
      "Prediction: "+result.classification,
      "Model-estimated unsafe risk score: "+
        (result.probability*100).toFixed(1)+"%",
      "Missing measurements: "+result.missing.join(", "),
      "",
      "Research prototype. Not a drinking-water certification."
    ].join("\n");

    const url=URL.createObjectURL(
      new Blob([report],{type:"text/plain"})
    );

    const a=document.createElement("a");
    a.href=url;
    a.download="jal-drishti-ai-assessment.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  return <>

    <section className={styles.advisorHero}>
      <span>LIVE PREDICTIVE INTELLIGENCE</span>
      <h2>Assess an incomplete water sample.</h2>
      <p>
        Machine learning inference using available
        laboratory measurements.
      </p>
      <BrainCircuit size={85}/>
    </section>

    <section className={styles.panel}>
      <div className={styles.panelHead}>
        <div>
          <span className={styles.sectionKicker}>
            MODEL INITIALIZATION
          </span>
          <h3>{model?"Prediction model ready":"Train prediction model"}</h3>
        </div>

        <button className={styles.primaryButton}
          disabled={busy}
          onClick={train}>
          <BrainCircuit size={16}/>
          {busy?"Training...":model?"Retrain model":"Train model"}
        </button>
      </div>

      <p className={styles.sourceIntro}>
        {model
          ?`${model.trainingSamples} labelled training records · Trained ${new Date(model.saved.trainedAt).toLocaleString()}`
          :"Uses the imported labelled dataset."}
        {" · Median imputation with missing indicators"}
      </p>

      {notice&&<p>{notice}</p>}
    </section>

    {model&&<section className={styles.panel}>

      <div className={styles.panelHead}>
        <div>
          <span className={styles.sectionKicker}>
            SAMPLE INPUT
          </span>
          <h3>Laboratory measurements</h3>
        </div>

        <button className={styles.secondaryAction}
          onClick={()=>{
            setValues({});
            setResult(null);
          }}>
          <RotateCcw size={15}/> Reset
        </button>
      </div>

      <p className={styles.sourceIntro}>
        Use the same units as the training dataset.
        Leave unavailable measurements blank.
      </p>

      <div className={styles.predictionInputs}>
        {model.features.map(f=>
          <label key={f}>
            <span>{f}</span>
            <input type="number" step="any"
              placeholder="Not measured"
              value={values[f]??""}
              onChange={e=>{
                setValues(old=>({
                  ...old,
                  [f]:e.target.value===""
                    ?null:Number(e.target.value)
                }));
                setResult(null);
              }}/>
          </label>
        )}
      </div>

      <button className={styles.primaryButton}
        onClick={predict}>
        <BrainCircuit size={18}/>
        Analyze water sample
      </button>

    </section>}

    {result&&model&&<section className={styles.panel}>

      <span className={styles.sectionKicker}>
        AI ASSESSMENT RESULT
      </span>

      <div className={styles.predictionResult}>
        <div className={styles.riskRing}
          style={{
            background:`conic-gradient(
              ${result.probability>=.5?"#c65b4b":"#329578"}
              ${result.probability*100}%,
              #e5ece8 0)`
          }}>
          <div>
            <strong>
              {(result.probability*100).toFixed(1)}%
            </strong>
            <small>Unsafe risk score</small>
          </div>
        </div>

        <div>
          <h2>{result.classification}</h2>
          <p>
            {result.observed} of {model.features.length}
            {" "}measurements provided.
          </p>
          <p>
            {result.missing.length} missing parameters.
          </p>
        </div>
      </div>


      <h3>AI-prioritized laboratory tests</h3>

      <p className={styles.sourceIntro}>
        Missing measurements ranked by estimated
        prediction sensitivity across observed
        dataset values.
      </p>

      {recommendations.length
        ?recommendations.map((r,i)=>
          <div className={styles.recommendation}
            key={r.feature}>
            <strong>#{i+1} — {r.feature}</strong>
            <p>
              {r.impact===null
                ?"Insufficient reference observations"
                :`Risk-score variation: ${r.impact.toFixed(1)} percentage points`}
            </p>
            <div style={{
              height:7,
              background:"#e5ece8",
              borderRadius:8,
              overflow:"hidden"
            }}>
              <div style={{
                height:"100%",
                width:`${r.impact??0}%`,
                background:"#287a68",
                transition:"width .6s ease"
              }}/>
            </div>
          </div>
        )
        :<p>All model input parameters provided.</p>
      }

      <p className={styles.sourceIntro}>
        Sensitivity-based ranking is not validated
        information gain or a substitute for mandatory
        laboratory safety tests.
      </p>


      <button className={styles.primaryButton}
        onClick={savePrediction}>
        Save analyzed sample
      </button>

      {historyNotice&&<p>{historyNotice}</p>}

      <button className={styles.secondaryAction}
        onClick={download}>
        <Download size={16}/> Export AI assessment
      </button>

      <p className={styles.sourceIntro}>
        Model probabilities are not calibrated safety guarantees.
        Predictions depend on training-data quality and do not
        establish whether water is safe to drink.
      </p>

    </section>}


    <section className={styles.panel}>
      <div className={styles.panelHead}>
        <div>
          <span className={styles.sectionKicker}>
            SAMPLE ARCHIVE
          </span>
          <h3>Prediction history</h3>
          <p>{history.length} saved assessments</p>
        </div>

        <button className={styles.secondaryAction}
          disabled={!history.length}
          onClick={exportHistory}>
          <Download size={16}/> Export history
        </button>
      </div>

      {!history.length&&
        <div className={styles.emptyState}>
          No saved predictions yet.
        </div>
      }

      {history.map(r=>
        <div className={styles.recommendation}
          key={r.id}>

          <div className={styles.panelHead}>
            <div>
              <strong>Sample {r.id.slice(0,8)}</strong>
              <p>{new Date(r.date).toLocaleString()}</p>
            </div>

            <strong style={{
              color:r.risk>=50?"#c65b4b":"#329578"
            }}>
              {r.risk.toFixed(1)}%
            </strong>
          </div>

          <p>{r.classification}</p>

          <details>
            <summary>View sample measurements</summary>

            {Object.entries(r.measurements).map(([k,v])=>
              <p key={k}>{k}: {v??"Not measured"}</p>
            )}

            <p>Missing: {r.missing.join(", ")||"None"}</p>

            <strong>Recommended tests</strong>

            {r.recommendations.map((test,i)=>
              <p key={test.feature}>
                {i+1}. {test.feature}
                {" — "}
                {test.impact===null
                  ?"Unavailable"
                  :test.impact.toFixed(1)+" pp"}
              </p>
            )}

            <p>
              Dataset: {r.dataset===fingerprint
                ?"Current dataset"
                :"Previous dataset"}
            </p>
          </details>

          <button className={styles.secondaryAction}
            onClick={()=>{
              if(window.confirm("Delete this assessment?")){
                updateHistory(
                  history.filter(x=>x.id!==r.id)
                );
              }
            }}>
            Delete record
          </button>
        </div>
      )}

      <p className={styles.sourceIntro}>
        Saved locally in this browser. These assessments
        are model predictions, not verified laboratory labels.
      </p>

    </section>

  </>;
}
