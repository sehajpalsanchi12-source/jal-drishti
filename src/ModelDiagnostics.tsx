import {useState} from "react";
import {
  LineChart,Line,XAxis,YAxis,
  CartesianGrid,Tooltip,Legend,
  ResponsiveContainer
} from "recharts";
import {
  runBenchmark,type WaterRow
} from "./waterAnalysis";
import styles from "./App.module.css";

export default function ModelDiagnostics({
  rows,headers,seed
}:{
  rows:WaterRow[];
  headers:string[];
  seed:number;
}){
  const [result,setResult]=useState<
    ReturnType<typeof runBenchmark>[] | null
  >(null);

  const [busy,setBusy]=useState(false);

  const pct=(v:number)=>`${(v*100).toFixed(1)}%`;

  const run=()=>{
    setBusy(true);
    setResult(null);

    setTimeout(()=>{
      try{
        setResult([
          runBenchmark(rows,headers,seed),
          ...Array.from({length:5},(_,i)=>
            runBenchmark(rows,headers,seed,i)
          )
        ]);
      }finally{
        setBusy(false);
      }
    },80);
  };

  const main=result?.[0];
  const folds=result?.slice(1)||[];

  const loss=main?.experiments.find(
    e=>e.method==="Median + missing indicators"
  )?.lossHistory||[];

  return <section className={styles.panel}>
    <div className={styles.panelHead}>
      <div>
        <span className={styles.sectionKicker}>
          ADVANCED MODEL DIAGNOSTICS
        </span>
        <h3>Generalization and reliability</h3>
      </div>

      <button className={styles.primaryButton}
        disabled={busy} onClick={run}>
        {busy?"Evaluating models...":"Run diagnostics"}
      </button>
    </div>

    <p className={styles.sourceIntro}>
      Stratified five-fold validation, training-test
      comparison and common test-set evaluation.
    </p>

    {main&&<>
      <h3>Overfitting assessment</h3>

      <div className={styles.tableWrap}>
        <table className={styles.dataTable}>
          <thead><tr>
            <th>Method</th>
            <th>Train balanced accuracy</th>
            <th>Test balanced accuracy</th>
            <th>Generalization gap</th>
            <th>Common-set balanced accuracy</th>
          </tr></thead>

          <tbody>
            {main.experiments.map(e=>{
              const tr=e.trainingMetrics;
              const te=e.metrics;
              const cm=e.commonMetrics;

              const a=tr?
                (tr.recall+tr.specificity)/2:0;
              const b=te?
                (te.recall+te.specificity)/2:0;

              return <tr key={e.method}>
                <td>{e.method}</td>
                <td>{tr?pct(a):"N/A"}</td>
                <td>{te?pct(b):"N/A"}</td>
                <td>{tr&&te?pct(a-b):"N/A"}</td>
                <td>{cm&&(cm.tp+cm.tn+cm.fp+cm.fn)>0?
                  pct((cm.recall+cm.specificity)/2):
                  "N/A"}</td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>

      <h3>Five-fold cross-validation</h3>

      <div className={styles.tableWrap}>
        <table className={styles.dataTable}>
          <thead><tr>
            <th>Method</th>
            <th>Valid folds</th>
            <th>Mean accuracy</th>
            <th>Mean unsafe recall</th>
            <th>Mean specificity</th>
            <th>Balanced accuracy</th>
          </tr></thead>

          <tbody>
            {main.experiments.map(e=>{
              const m=folds.flatMap(f=>{
                const v=f.experiments.find(
                  x=>x.method===e.method
                )?.metrics;
                return v?[v]:[];
              });

              const avg=(fn:(v:typeof m[number])=>number)=>
                m.length?pct(
                  m.reduce((s,v)=>s+fn(v),0)/m.length
                ):"N/A";

              return <tr key={e.method}>
                <td>{e.method}</td>
                <td>{m.length}/5</td>
                <td>{avg(v=>v.accuracy)}</td>
                <td>{avg(v=>v.recall)}</td>
                <td>{avg(v=>v.specificity)}</td>
                <td>{avg(v=>
                  (v.recall+v.specificity)/2
                )}</td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>

      <h3>Training loss</h3>

      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={loss.map((v,i)=>({
          epoch:i*10,loss:v
        }))}>
          <CartesianGrid strokeDasharray="3 3"/>
          <XAxis dataKey="epoch"/>
          <YAxis/>
          <Tooltip/>
          <Line type="monotone" dataKey="loss"
            stroke="#287a68" strokeWidth={3}
            dot={false}/>
        </LineChart>
      </ResponsiveContainer>

      <h3>Missingness robustness</h3>

      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={main.curve.map(p=>({
          ...p,
          recall:p.recall===null?null:p.recall*100,
          specificity:
            (p as {specificity?:number}).specificity===undefined
            ?null:
            (p as {specificity:number}).specificity*100,
          balancedAccuracy:
            (p as {balancedAccuracy?:number}).balancedAccuracy===undefined
            ?null:
            (p as {balancedAccuracy:number}).balancedAccuracy*100
        }))}>
          <CartesianGrid strokeDasharray="3 3"/>
          <XAxis dataKey="missingPct" unit="%"/>
          <YAxis domain={[0,100]} unit="%"/>
          <Tooltip/>
          <Legend/>
          <Line dataKey="recall"
            name="Unsafe recall" stroke="#287a68"/>
          <Line dataKey="specificity"
            name="Specificity" stroke="#c65b4b"/>
          <Line dataKey="balancedAccuracy"
            name="Balanced accuracy" stroke="#5876b4"/>
        </LineChart>
      </ResponsiveContainer>

      <p className={styles.sourceIntro}>
        Cross-validation is internal evaluation, not
        independent field validation. Additional masking
        simulates missing measurements. High recall alone
        does not establish model reliability.
      </p>
    </>}
  </section>;
}
