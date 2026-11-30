import {useMemo,useState} from "react";
import {Search,Download,ChevronLeft,ChevronRight,X}
from "lucide-react";
import {assessRows,nextTestAdvice,type WaterRow}
from "./waterAnalysis";
import styles from "./App.module.css";

type Props = {
  rows:WaterRow[];
  headers:string[];
};

export default function SampleExplorer({
  rows,headers
}:Props){

  const [search,setSearch]=useState("");
  const [status,setStatus]=useState("ALL");
  const [page,setPage]=useState(0);
  const [selected,setSelected]=useState<number|null>(null);

  const assessments=useMemo(
    ()=>assessRows(rows,headers),[rows,headers]
  );

  const filtered=useMemo(()=>rows.map((r,i)=>({
    row:r,index:i,assessment:assessments[i]
  })).filter(item=>
    (status==="ALL"||item.assessment.status===status)&&
    (
      String(item.index+1)===search||
      headers.some(h=>String(item.row[h]??"")
        .toLowerCase().includes(search.toLowerCase()))
    )
  ),[rows,headers,assessments,search,status]);

  const pageSize=20;
  const pages=Math.max(1,Math.ceil(filtered.length/pageSize));
  const currentPage=Math.min(page,pages-1);

  const sample=selected===null?null:rows[selected];
  const assessment=selected===null?null:assessments[selected];

  const advice=sample?nextTestAdvice([sample],headers):[];

  const download=()=>{
    if(!sample||!assessment||selected===null)return;

    const report=[
      "JAL-DRISHTI | SAMPLE SCREENING REPORT",
      "Sample: "+(selected+1),
      "Generated: "+new Date().toLocaleString(),
      "Status: "+assessment.status,
      "",
      "PARAMETER READINGS",
      ...headers.map(h=>h+": "+(sample[h]??"Not measured")),
      "",
      "SCREENING VIOLATIONS",
      ...(assessment.violations.length
        ?assessment.violations:["None detected"]),
      "",
      "RECOMMENDED NEXT TESTS",
      ...advice.map(a=>a.parameter),
      "",
      "Screening support only. Not drinking-water certification."
    ].join("\n");

    const url=URL.createObjectURL(
      new Blob([report],{type:"text/plain"})
    );

    const a=document.createElement("a");
    a.href=url;
    a.download=`sample-${selected+1}-report.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return <>

    <section className={styles.panel}>

      <div className={styles.panelHead}>
        <div>
          <span className={styles.sectionKicker}>
            SAMPLE INVESTIGATION
          </span>
          <h3>{filtered.length} matching samples</h3>
        </div>
      </div>

      <div className={styles.sampleToolbar}>
        <div className={styles.searchBox}>
          <Search size={17}/>
          <input value={search}
            placeholder="Search sample ID or readings"
            onChange={e=>{
              setSearch(e.target.value);
              setPage(0);
            }}/>
        </div>

        <select className={styles.chartSelect}
          value={status}
          onChange={e=>{
            setStatus(e.target.value);
            setPage(0);
          }}>
          <option value="ALL">All screening statuses</option>
          <option value="UNSAFE">Unsafe flags</option>
          <option value="SCREENING-PASS">Screening pass</option>
          <option value="INDETERMINATE">Indeterminate</option>
        </select>
      </div>

      <div className={styles.tableWrap}>
        <table className={styles.dataTable}>
          <thead>
            <tr>
              <th>Sample ID</th>
              {headers.slice(0,5).map(h=>
                <th key={h}>{h}</th>
              )}
              <th>Status</th>
              <th>Investigation</th>
            </tr>
          </thead>

          <tbody>
            {filtered.slice(
              currentPage*pageSize,
              (currentPage+1)*pageSize
            ).map(item=>
              <tr key={item.index}>
                <td>JD-{String(item.index+1).padStart(4,"0")}</td>

                {headers.slice(0,5).map(h=>
                  <td key={h}>
                    {typeof item.row[h]==="number"
                      ?Number(item.row[h]).toFixed(2)
                      :String(item.row[h]??"Missing")}
                  </td>
                )}

                <td>
                  <span className={
                    item.assessment.status==="UNSAFE"
                      ?styles.badgeUnsafe
                      :item.assessment.status==="SCREENING-PASS"
                      ?styles.badgeSafe
                      :styles.badgeUnknown
                  }>
                    {item.assessment.status}
                  </span>
                </td>

                <td>
                  <button className={styles.inspectButton}
                    onClick={()=>setSelected(item.index)}>
                    Inspect
                  </button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {!filtered.length&&
        <div className={styles.emptyState}>
          No matching samples.
        </div>
      }

      <div className={styles.pagination}>
        <button className={styles.secondaryAction}
          disabled={currentPage===0}
          onClick={()=>setPage(currentPage-1)}>
          <ChevronLeft size={16}/> Previous
        </button>

        <span>Page {currentPage+1} of {pages}</span>

        <button className={styles.secondaryAction}
          disabled={currentPage>=pages-1}
          onClick={()=>setPage(currentPage+1)}>
          Next <ChevronRight size={16}/>
        </button>
      </div>

    </section>

    {sample&&assessment&&selected!==null&&
      <div className={styles.modalBackdrop}
        onMouseDown={e=>{
          if(e.target===e.currentTarget)setSelected(null);
        }}>

        <section className={styles.sampleDrawer}
          role="dialog" aria-modal="true">

          <div className={styles.panelHead}>
            <div>
              <span className={styles.sectionKicker}>
                SAMPLE INTELLIGENCE
              </span>
              <h3>JD-{String(selected+1).padStart(4,"0")}</h3>
            </div>

            <button className={styles.iconButton}
              onClick={()=>setSelected(null)}>
              <X size={22}/>
            </button>
          </div>

          <div className={styles.sampleSummary}>
            <small>SCREENING STATUS</small>
            <h2>{assessment.status}</h2>
            <p>{assessment.tested} screening parameters evaluated</p>
          </div>

          <h3>Laboratory measurements</h3>

          <div className={styles.readingGrid}>
            {headers.map(h=>
              <div key={h}>
                <small>{h}</small>
                <strong>
                  {typeof sample[h]==="number"
                    ?Number(sample[h]).toFixed(2)
                    :String(sample[h]??"Missing")}
                </strong>
              </div>
            )}
          </div>

          <h3>Screening violations</h3>

          {assessment.violations.length
            ?assessment.violations.map(v=>
              <div className={styles.violation} key={v}>
                {v}
              </div>
            )
            :<p>No measured screening exceedances detected.</p>
          }

          <h3>Recommended next laboratory tests</h3>

          {advice.length
            ?advice.map(a=>
              <div className={styles.recommendation}
                key={a.parameter}>
                {a.parameter} — measurement missing
              </div>
            )
            :<p>No missing recognised parameters.</p>
          }

          <button className={styles.primaryButton}
            onClick={download}>
            <Download size={16}/> Download sample report
          </button>

          <p className={styles.sourceIntro}>
            Screening results do not certify drinking-water safety.
          </p>

        </section>
      </div>
    }

  </>;
}
