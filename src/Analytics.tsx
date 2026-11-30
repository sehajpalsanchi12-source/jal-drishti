import { useState } from "react";
import {
  ResponsiveContainer, PieChart, Pie, Cell,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend
} from "recharts";
import type { WaterRow, ColumnSummary } from "./waterAnalysis";
import styles from "./App.module.css";

type Props = {
  rows: WaterRow[];
  summaries: ColumnSummary[];
  counts: {
    unsafe: number;
    pass: number;
    indeterminate: number;
  };
  mode: "overview" | "explorer";
};

const colors = ["#c65b4b", "#329578", "#d6a64d"];

export default function Analytics({
  rows, summaries, counts, mode
}: Props) {

  const [selected, setSelected] = useState("");

  const numeric = summaries.filter(s =>
    s.mean !== null &&
    !/potability|label|target|latitude|longitude/i.test(s.name)
  );

  const parameter = numeric.some(s => s.name === selected)
    ? selected
    : numeric[0]?.name || "";

  const distribution = rows
    .map(r => r[parameter])
    .filter((v): v is number =>
      typeof v === "number" && Number.isFinite(v)
    );

  const min = distribution.reduce((a,b)=>Math.min(a,b),Infinity);
  const max = distribution.reduce((a,b)=>Math.max(a,b),-Infinity);
  const width = (max - min) / 10 || 1;

  const histogram = distribution.length
    ? Array.from({length:10},(_,i)=>({
        range: (min+i*width).toFixed(1),
        samples: distribution.filter(v =>
          Math.min(9,Math.floor((v-min)/width))===i
        ).length
      }))
    : [];

  const quality = summaries.map(s=>({
    name:s.name,
    Present:s.present,
    Missing:s.missing
  }));

  const screening = [
    {name:"Unsafe flags",value:counts.unsafe},
    {name:"Screening pass",value:counts.pass},
    {name:"Indeterminate",value:counts.indeterminate}
  ];

  return (
    <div className={styles.analyticsGrid}>

      {mode === "overview" && (
        <article className={styles.panel}>
          <span className={styles.sectionKicker}>
            SCREENING INTELLIGENCE
          </span>
          <h3>Water screening profile</h3>

          <ResponsiveContainer width="100%" height={290}>
            <PieChart>
              <Pie
                data={screening}
                dataKey="value"
                nameKey="name"
                innerRadius={65}
                outerRadius={100}
                paddingAngle={3}
                animationDuration={900}
              >
                {screening.map((s,i)=>(
                  <Cell key={s.name} fill={colors[i]}/>
                ))}
              </Pie>
              <Tooltip/>
              <Legend/>
            </PieChart>
          </ResponsiveContainer>

          <p className={styles.sourceIntro}>
            Based on imported measurements and configured
            screening limits, not laboratory certification.
          </p>
        </article>
      )}

      <article className={styles.panel}>
        <span className={styles.sectionKicker}>
          DATA COMPLETENESS
        </span>
        <h3>Parameter availability</h3>

        <ResponsiveContainer width="100%" height={310}>
          <BarChart data={quality} layout="vertical"
            margin={{left:25,right:15}}>
            <CartesianGrid strokeDasharray="3 3"
              horizontal={false}/>
            <XAxis type="number" fontSize={11}/>
            <YAxis type="category" dataKey="name"
              width={105} fontSize={10}/>
            <Tooltip/>
            <Legend/>
            <Bar dataKey="Present" stackId="a"
              fill="#318d76" animationDuration={800}/>
            <Bar dataKey="Missing" stackId="a"
              fill="#e5b96c" animationDuration={1000}/>
          </BarChart>
        </ResponsiveContainer>
      </article>

      {mode === "explorer" && (
        <article className={styles.panel}>
          <div className={styles.panelHead}>
            <div>
              <span className={styles.sectionKicker}>
                DISTRIBUTION ANALYSIS
              </span>
              <h3>Parameter distribution</h3>
            </div>
            <select
              className={styles.chartSelect}
              value={parameter}
              onChange={e=>setSelected(e.target.value)}
            >
              {numeric.map(s=>(
                <option key={s.name}>{s.name}</option>
              ))}
            </select>
          </div>

          <ResponsiveContainer width="100%" height={310}>
            <BarChart data={histogram}>
              <CartesianGrid strokeDasharray="3 3"
                vertical={false}/>
              <XAxis dataKey="range" fontSize={10}/>
              <YAxis fontSize={11}/>
              <Tooltip/>
              <Bar dataKey="samples"
                fill="#318d76"
                radius={[5,5,0,0]}
                animationDuration={900}/>
            </BarChart>
          </ResponsiveContainer>

          <p className={styles.sourceIntro}>
            {distribution.length} valid numeric measurements.
            Missing observations excluded.
          </p>
        </article>
      )}

    </div>
  );
}
