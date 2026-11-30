import {useState} from "react";
import {
  ResponsiveContainer, BarChart, Bar,
  LineChart, Line, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend
} from "recharts";
import type {Experiment} from "./waterAnalysis";
import styles from "./App.module.css";

type Props = {
  experiments: Experiment[];
  curve: {
    missingPct:number;
    recall:number|null;
  }[];
};

export default function ModelCharts({
  experiments,curve
}:Props){

  const valid = experiments.filter(e=>e.metrics);
  const [selected,setSelected] = useState("");

  const chosen = valid.find(e=>e.method===selected)
    || valid[0];

  const comparison = valid.map(e=>({
    name:e.method
      .replace(" imputation","")
      .replace("Complete-case baseline","Complete case")
      .replace("Median + missing indicators","Median + flags"),
    Accuracy:Number((e.metrics!.accuracy*100).toFixed(1)),
    "Unsafe recall":Number((e.metrics!.recall*100).toFixed(1)),
    F1:Number((e.metrics!.f1*100).toFixed(1))
  }));

  const performance = curve.map(p=>({
    missing:p.missingPct+"%",
    Recall:p.recall===null?null:
      Number((p.recall*100).toFixed(1))
  }));

  const m = chosen?.metrics;

  return <>

    <div className={styles.analyticsGrid}>

      <article className={styles.panel}>
        <span className={styles.sectionKicker}>
          MODEL COMPARISON
        </span>
        <h3>Classification performance (%)</h3>

        <ResponsiveContainer width="100%" height={310}>
          <BarChart data={comparison}>
            <CartesianGrid strokeDasharray="3 3"
              vertical={false}/>
            <XAxis dataKey="name" fontSize={10}/>
            <YAxis domain={[0,100]} fontSize={11}/>
            <Tooltip/>
            <Legend/>
            <Bar dataKey="Accuracy" fill="#318d76"
              radius={[4,4,0,0]}/>
            <Bar dataKey="Unsafe recall" fill="#d6a64d"
              radius={[4,4,0,0]}/>
            <Bar dataKey="F1" fill="#6388b0"
              radius={[4,4,0,0]}/>
          </BarChart>
        </ResponsiveContainer>
      </article>

      <article className={styles.panel}>
        <span className={styles.sectionKicker}>
          ROBUSTNESS ANALYSIS
        </span>
        <h3>Performance vs missingness</h3>

        <ResponsiveContainer width="100%" height={310}>
          <LineChart data={performance}>
            <CartesianGrid strokeDasharray="3 3"/>
            <XAxis dataKey="missing"/>
            <YAxis domain={[0,100]}/>
            <Tooltip/>
            <Legend/>
            <Line type="monotone"
              dataKey="Recall"
              name="Unsafe recall (%)"
              stroke="#237761"
              strokeWidth={3}
              dot={{r:5}}
              animationDuration={1200}/>
          </LineChart>
        </ResponsiveContainer>

        <p className={styles.sourceIntro}>
          Additional missingness applied to held-out
          records using the median + indicators model.
        </p>
      </article>

    </div>

    {m && <article className={styles.panel}>
      <div className={styles.panelHead}>
        <div>
          <span className={styles.sectionKicker}>
            CLASSIFICATION DIAGNOSTICS
          </span>
          <h3>Confusion matrix</h3>
        </div>

        <select className={styles.chartSelect}
          value={chosen.method}
          onChange={e=>setSelected(e.target.value)}>
          {valid.map(e=>
            <option key={e.method}>{e.method}</option>
          )}
        </select>
      </div>

      <div className={styles.confusionGrid}>
        <div className={styles.matrixGood}>
          <span>True positive</span>
          <strong>{m.tp}</strong>
          <small>Unsafe correctly detected</small>
        </div>
        <div className={styles.matrixBad}>
          <span>False negative</span>
          <strong>{m.fn}</strong>
          <small>Unsafe samples missed</small>
        </div>
        <div className={styles.matrixBad}>
          <span>False positive</span>
          <strong>{m.fp}</strong>
          <small>Potable samples flagged</small>
        </div>
        <div className={styles.matrixGood}>
          <span>True negative</span>
          <strong>{m.tn}</strong>
          <small>Potable correctly classified</small>
        </div>
      </div>

      <p className={styles.sourceIntro}>
        Evaluated samples: {chosen.evaluated}.
        Unsafe is the positive class.
      </p>
    </article>}

  </>;
}
