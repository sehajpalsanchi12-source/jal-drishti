import {useState,useMemo} from "react";
import {FileText,Download,Printer} from "lucide-react";
import {
  summarize,assessRows,runBenchmark,nextTestAdvice,
  type WaterRow
} from "./waterAnalysis";
import styles from "./App.module.css";

export default function Reports({
  rows,headers
}:{rows:WaterRow[];headers:string[]}){

  const [benchmark,setBenchmark]=useState<
    ReturnType<typeof runBenchmark>|null
  >(null);

  const summaries=useMemo(
    ()=>summarize(rows,headers),[rows,headers]
  );

  const assessments=useMemo(
    ()=>assessRows(rows,headers),[rows,headers]
  );

  const advice=nextTestAdvice(rows,headers);

  const missing=summaries.reduce(
    (s,p)=>s+p.missing,0
  );

  const unsafe=assessments.filter(
    a=>a.status==="UNSAFE"
  ).length;

  const pass=assessments.filter(
    a=>a.status==="SCREENING-PASS"
  ).length;

  const unknown=rows.length-unsafe-pass;

  const pct=(v:number)=>(v*100).toFixed(2)+"%";

  const report=[
    "JAL-DRISHTI",
    "WATER QUALITY INTELLIGENCE REPORT",
    "Generated: "+new Date().toLocaleString(),
    "",
    "1. DATASET OVERVIEW",
    "Records: "+rows.length,
    "Columns: "+headers.length,
    "Missing cells: "+missing,
    "Completeness: "+(
      100*(1-missing/Math.max(1,rows.length*headers.length))
    ).toFixed(2)+"%",
    "",
    "2. SCREENING RESULTS",
    "Unsafe flags: "+unsafe,
    "Screening pass: "+pass,
    "Indeterminate: "+unknown,
    "",
    "3. PARAMETER STATISTICS",
    ...summaries.map(s=>
      `${s.name}: Present ${s.present}, Missing ${s.missing}, Mean ${s.mean?.toFixed(2)??"N/A"}`
    ),
    "",
    "4. MACHINE LEARNING EVALUATION",
    benchmark?.labelNote??"Benchmark not executed.",
    ...(benchmark?.experiments.flatMap(e=>[
      "",
      e.method,
      "Evaluated records: "+e.evaluated,
      e.metrics?[
        "Accuracy: "+pct(e.metrics.accuracy),
        "Unsafe recall: "+pct(e.metrics.recall),
        "Precision: "+pct(e.metrics.precision),
        "F1 score: "+pct(e.metrics.f1),
        "Specificity: "+pct(e.metrics.specificity),
        `TP: ${e.metrics.tp}, TN: ${e.metrics.tn}, FP: ${e.metrics.fp}, FN: ${e.metrics.fn}`
      ].join("\n"):e.note
    ])??[]),
    "",
    "5. PERFORMANCE VS MISSINGNESS",
    ...(benchmark?.curve.map(p=>
      `${p.missingPct}% additional masking: ${
        p.recall===null?"N/A":pct(p.recall)
      } unsafe recall`
    )??[]),
    "",
    "6. RECOMMENDED LABORATORY TESTS",
    ...advice.map((a,i)=>
      `${i+1}. ${a.parameter}: ${a.missing} missing measurements`
    ),
    "",
    "7. LIMITATIONS",
    "Screening and model predictions are decision-support outputs.",
    "Synthetic datasets are not independent field validation.",
    "Results do not certify drinking-water safety."
  ].join("\n");

  const download=()=>{
    const url=URL.createObjectURL(
      new Blob([report],{type:"text/plain"})
    );
    const a=document.createElement("a");
    a.href=url;
    a.download="JAL-DRISHTI-Analysis-Report.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  const print=()=>{
    const w=window.open("","_blank");
    if(!w)return;

    w.document.title="JAL-DRISHTI Analysis Report";

    const pre=w.document.createElement("pre");
    pre.textContent=report;
    pre.style.cssText=
      "white-space:pre-wrap;font:13px/1.7 Arial;padding:25px;color:#173f38";

    w.document.body.appendChild(pre);
    w.focus();
    w.print();
  };

  return <>

    <section className={styles.advisorHero}>
      <span>REPORTING WORKSPACE</span>
      <h2>Turn analysis into actionable evidence.</h2>
      <p>Generate reports from the current imported dataset.</p>
      <FileText size={85}/>
    </section>

    <section className={styles.panel}>
      <div className={styles.panelHead}>
        <div>
          <span className={styles.sectionKicker}>
            REPORT CONFIGURATION
          </span>
          <h3>Comprehensive analysis report</h3>
        </div>
      </div>

      <div className={styles.geoToolbar}>
        <button className={styles.primaryButton}
          onClick={()=>setBenchmark(
            runBenchmark(rows,headers,42)
          )}>
          Generate full report
        </button>

        <button className={styles.secondaryAction}
          onClick={download}>
          <Download size={16}/> Download TXT
        </button>

        <button className={styles.secondaryAction}
          onClick={print}>
          <Printer size={16}/> Print / Save PDF
        </button>
      </div>

      <p className={styles.sourceIntro}>
        {benchmark
          ?"ML evaluation included."
          :"Generate full report to include ML evaluation."}
      </p>

      <pre className={styles.reportPreview}>
        {report}
      </pre>

    </section>
  </>;
}
