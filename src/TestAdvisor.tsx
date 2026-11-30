import {useMemo,useState} from "react";
import {FlaskConical,ArrowRight,Download} from "lucide-react";
import {
  resolveColumns,type WaterRow
} from "./waterAnalysis";
import styles from "./App.module.css";

const benchmarkParameters=[
  {key:"ph",name:"pH",weight:5,
    reason:"Acidity and alkalinity assessment."},
  {key:"turbidity",name:"Turbidity",weight:5,
    reason:"Suspended particles and treatment effectiveness."},
  {key:"solids",name:"Total dissolved solids",weight:4,
    reason:"Dissolved mineral concentration."},
  {key:"sulfate",name:"Sulfate",weight:4,
    reason:"Chemical quality and mineral contamination."},
  {key:"hardness",name:"Hardness",weight:3,
    reason:"Calcium and magnesium concentration."},
  {key:"chloramines",name:"Chloramines",weight:4,
    reason:"Disinfectant residual assessment."},
  {key:"conductivity",name:"Conductivity",weight:3,
    reason:"Dissolved ionic content."},
  {key:"organic_carbon",name:"Organic carbon",weight:4,
    reason:"Organic matter assessment."},
  {key:"trihalomethanes",name:"Trihalomethanes",weight:5,
    reason:"Disinfection by-product assessment."}
];


const fieldParameters=[
  {key:"ph",name:"pH",weight:5},
  {key:"conductivity",name:"Electrical conductivity",weight:3},
  {key:"solids",name:"Total dissolved solids",weight:4},
  {key:"carbonate",name:"Carbonate",weight:2},
  {key:"bicarbonate",name:"Bicarbonate",weight:2},
  {key:"alkalinity",name:"Total alkalinity",weight:3},
  {key:"chloride",name:"Chloride",weight:4},
  {key:"nitrate",name:"Nitrate nitrogen",weight:5},
  {key:"sulfate",name:"Sulfate",weight:4},
  {key:"phosphate",name:"Phosphate",weight:3},
  {key:"silica",name:"Silica",weight:2},
  {key:"fluoride",name:"Fluoride",weight:5},
  {key:"hardness",name:"Total hardness",weight:3},
  {key:"calcium",name:"Calcium",weight:3},
  {key:"magnesium",name:"Magnesium",weight:3},
  {key:"sodium",name:"Sodium",weight:3},
  {key:"potassium",name:"Potassium",weight:2},
  {key:"iron",name:"Iron",weight:4},
  {key:"arsenic",name:"Arsenic",weight:5},
  {key:"uranium",name:"Uranium",weight:5},
  {key:"manganese",name:"Manganese",weight:4},
  {key:"copper",name:"Copper",weight:4},
  {key:"lead",name:"Lead",weight:5},
  {key:"zinc",name:"Zinc",weight:3},
  {key:"nickel",name:"Nickel",weight:5},
  {key:"cadmium",name:"Cadmium",weight:5},
  {key:"chromium",name:"Chromium",weight:5}
].map(p=>({
  ...p,
  reason:"Improve measurement coverage for "+p.name+"."
}));

const normalize=(v:string)=>
  v.toLowerCase().replace(/[^a-z0-9]/g,"");

const fieldAliases:Record<string,string[]>={
  ph:["ph","potentialofhydrogenph"],
  conductivity:["conductivityuscm","electricconductivityscm"],
  solids:["solidsmgl","tdsmgl","totaldissolvedsolidsmgl"],
  alkalinity:["totalalkalinitymglascaco3","totalalkalinitymgl"],
  nitrate:["nitratenmgnl"],
  sulfate:["sulfatemgl","sulphatemgl"],
  hardness:["hardnessmgl","totalhardnessmgcaco3l"]
};

function findFieldColumn(key:string,headers:string[]){
  const names=[
    key,
    key+"mgl",
    ...(fieldAliases[key]||[])
  ];

  return headers.find(h=>names.includes(normalize(h)));
}

const missing=(v:unknown)=>
  v===null||v===undefined||
  String(v).trim()===""||
  !Number.isFinite(Number(v));

export default function TestAdvisor({
  rows,headers
}:{rows:WaterRow[];headers:string[]}){

  const [sample,setSample]=useState("ALL");
  const [budget,setBudget]=useState(3);

  const selected=useMemo(()=>
    sample==="ALL"?rows:
    rows.slice(Number(sample),Number(sample)+1),
    [rows,sample]
  );


  const isFieldDataset=headers.some(h=>
    ["arsenicmgl","nitratenmgnl","uraniummgl",
     "conductivityuscm"].includes(normalize(h))
  );

  const parameters=isFieldDataset?
    fieldParameters:benchmarkParameters;

  const columns=resolveColumns(headers);

  if(isFieldDataset){
    for(const p of fieldParameters){
      const col=findFieldColumn(p.key,headers);
      if(col)columns[p.key]=col;
    }
  }


  const recommendations=parameters.map(p=>{
    const col=columns[p.key];
    const count=selected.filter(r=>
      !col||missing(r[col])
    ).length;

    const gap=selected.length?
      count/selected.length:0;

    return {
      ...p,
      count,
      gap,
      score:gap*p.weight*20
    };
  }).filter(p=>p.count>0)
    .sort((a,b)=>b.score-a.score);

  const plan=recommendations.slice(0,Math.min(budget,parameters.length));

  const total=selected.length*parameters.length;

  const absent=recommendations.reduce(
    (sum,p)=>sum+p.count,0
  );

  const recovered=plan.reduce(
    (sum,p)=>sum+p.count,0
  );

  const before=total?100*(total-absent)/total:0;
  const after=total?100*(total-absent+recovered)/total:0;

  const download=()=>{
    const report=[
      "JAL-DRISHTI | LABORATORY TEST PLAN",
      "Generated: "+new Date().toLocaleString(),
      "Scope: "+(sample==="ALL"?"All samples":
        "Sample "+(Number(sample)+1)),
      "",
      ...plan.map((p,i)=>
        `${i+1}. ${p.name} | ${p.count} missing measurements | Priority ${p.score.toFixed(1)}/100`
      ),
      "",
      "Current coverage: "+before.toFixed(1)+"%",
      "Potential coverage: "+after.toFixed(1)+"%",
      "Priority is heuristic, not validated information gain.",
      "Coverage does not certify drinking-water safety."
    ].join("\n");

    const url=URL.createObjectURL(
      new Blob([report],{type:"text/plain"})
    );

    const a=document.createElement("a");
    a.href=url;
    a.download="jal-drishti-test-plan.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  return <>

    <section className={styles.advisorHero}>
      <span>DECISION SUPPORT ENGINE</span>
      <h2>Make every laboratory test count.</h2>
      <p>
        Prioritize measurements using missing-data coverage
        and configurable parameter importance.
      </p>
      <FlaskConical size={80}/>
    </section>

    <section className={styles.panel}>
      <div className={styles.panelHead}>
        <div>
          <span className={styles.sectionKicker}>
            TEST PLANNING
          </span>
          <h3>Configure investigation</h3>
        </div>

        <select className={styles.chartSelect}
          value={sample}
          onChange={e=>setSample(e.target.value)}>
          <option value="ALL">Entire dataset</option>
          {rows.map((_,i)=>
            <option key={i} value={i}>
              Sample JD-{String(i+1).padStart(4,"0")}
            </option>
          )}
        </select>
      </div>

      <div className={styles.budgetControl}>
        <label>Maximum parameter types: {budget}</label>
        <input type="range" min="1" max={parameters.length}
          value={budget}
          onChange={e=>setBudget(Number(e.target.value))}/>
      </div>

      <div className={styles.geoStats}>
        <div>
          <small>Current coverage</small>
          <strong>{before.toFixed(1)}%</strong>
        </div>
        <div>
          <small>Potential coverage</small>
          <strong>{after.toFixed(1)}%</strong>
        </div>
        <div>
          <small>Recommended parameters</small>
          <strong>{plan.length}</strong>
        </div>
        <div>
          <small>Measurements required</small>
          <strong>{recovered}</strong>
        </div>
      </div>

      <div className={styles.coverageTrack}>
        <i style={{width:after+"%"}}/>
        <b style={{width:before+"%"}}/>
      </div>

      <p className={styles.sourceIntro}>
        {parameters.length} parameters tracked in {isFieldDataset ? "field dataset" : "benchmark dataset"} mode. Potential coverage assumes all recommended missing
        measurements are successfully collected.
      </p>
    </section>

    <section className={styles.panel}>
      <div className={styles.panelHead}>
        <div>
          <span className={styles.sectionKicker}>
            PRIORITIZED RECOMMENDATIONS
          </span>
          <h3>Recommended laboratory tests</h3>
        </div>

        <button className={styles.secondaryAction}
          onClick={download}>
          <Download size={15}/> Export plan
        </button>
      </div>

      {plan.map((p,i)=>
        <div className={styles.testCard} key={p.key}>
          <div className={styles.testRank}>
            {String(i+1).padStart(2,"0")}
          </div>

          <div className={styles.testDetails}>
            <h3>{p.name}</h3>
            <p>{p.reason}</p>
            <small>
              {p.count} missing measurements ·
              {(p.gap*100).toFixed(1)}% coverage gap
            </small>
          </div>

          <div className={styles.testScore}>
            <strong>{p.score.toFixed(0)}</strong>
            <small>Priority / 100</small>
          </div>

          <ArrowRight size={18}/>
        </div>
      )}

      {!plan.length&&
        <div className={styles.emptyState}>
          All tracked parameters are available for this selection.
        </div>
      }

      <p className={styles.sourceIntro}>
        Priority = missing fraction × assigned importance × 20.
        This is a transparent heuristic, not validated
        expected information gain or clinical advice.
        Other chemical and microbiological tests may be required.
      </p>

    </section>

  </>;
}
