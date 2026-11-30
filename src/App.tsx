import {get,set} from "idb-keyval";







import React,{useMemo,useState,useEffect,lazy,Suspense}from"react";
import{Activity,ArrowDownToLine,ArrowRight,Bell,ChevronDown,CircleHelp,CloudUpload,Droplets,FileSpreadsheet,FlaskConical,Gauge,Layers3,MapPinned,Menu,Search,ShieldAlert,ShieldCheck,Sparkles,Waves,X,Database,BrainCircuit}from"lucide-react";
import styles from"./App.module.css";


import{parseWaterCsv,summarize,assessRows,runBenchmark,nextTestAdvice,type WaterRow}from"./waterAnalysis";
const ModelDiagnostics=lazy(()=>import("./ModelDiagnostics"));
const Reports=lazy(()=>import("./Reports"));
const Predictor=lazy(()=>import("./Predictor"));
const TestAdvisor=lazy(()=>import("./TestAdvisor"));
const SampleExplorer=lazy(()=>import("./SampleExplorer"));
const ModelCharts=lazy(()=>import("./ModelCharts"));
const WaterMap=lazy(()=>import("./WaterMap"));
const Analytics=lazy(()=>import("./Analytics"));

const nav=[{label:"Overview",icon:Gauge},{label:"Water samples",icon:Droplets},{label:"Data explorer",icon:Layers3},{label:"Model lab",icon:Activity},{label:"AI prediction",icon:BrainCircuit},{label:"Test advisor",icon:FlaskConical},{label:"Geography",icon:MapPinned},{label:"Reports",icon:FileSpreadsheet}];
const fmt=(v:number|null)=>v===null?"—":v.toFixed(2);
export default function App(){
const[active,setActive]=useState("Overview"),[menuOpen,setMenuOpen]=useState(false),[showUpload,setShowUpload]=useState(false),[notice,setNotice]=useState(""),[fileName,setFileName]=useState(""),[rows,setRows]=useState<WaterRow[]>([]),[headers,setHeaders]=useState<string[]>([]),[errors,setErrors]=useState<string[]>([]),[seed,setSeed]=useState(42),[hasRun,setHasRun]=useState(false);

const [storageReady,setStorageReady]=useState(false);
const [benchmarkRows,setBenchmarkRows]=useState<WaterRow[]>([]);
const [benchmarkHeaders,setBenchmarkHeaders]=useState<string[]>([]);
const [benchmarkError,setBenchmarkError]=useState("");

useEffect(()=>{
  let cancelled=false;

  async function loadBenchmark(){
    try{
      const response=await fetch(
        import.meta.env.BASE_URL+"data/water-potability.csv"
      );

      if(!response.ok)
        throw new Error("Benchmark dataset unavailable");

      const parsed=parseWaterCsv(await response.text());

      if(parsed.rejected || !parsed.rows.length)
        throw new Error("Benchmark dataset invalid");

      if(!cancelled){
        setBenchmarkRows(parsed.rows);
        setBenchmarkHeaders(parsed.headers);
      }
    }catch(error){
      if(!cancelled)
        setBenchmarkError(String(error));
    }
  }

  loadBenchmark();
  return ()=>{cancelled=true};
},[]);

const [savingDataset,setSavingDataset]=useState(false);

useEffect(()=>{
  let cancelled=false;

  const restoreDataset=async()=>{
    try{
      let data=await get("jd-main-dataset-v2");

      if(!data){
        const old=localStorage.getItem("jal-drishti-dataset");

        if(old){
          data=JSON.parse(old);

          await set("jd-main-dataset-v2",data);

          localStorage.removeItem("jal-drishti-dataset");
        }
      }


      if(!data){
        const response=await fetch(
          import.meta.env.BASE_URL+"data/punjab-groundwater.csv"
        );

        if(!response.ok)
          throw new Error("Default dataset unavailable");

        const parsed=parseWaterCsv(await response.text());

        if(parsed.rejected || !parsed.rows.length)
          throw new Error("Default dataset invalid");

        data={
          rows:parsed.rows,
          headers:parsed.headers,
          fileName:"Punjab Groundwater - CGWB.csv"
        };

        await set("jd-main-dataset-v2",data);
      }

      if(!cancelled && data){

        setRows(data.rows);
        setHeaders(data.headers);
        setFileName(data.fileName);
      }
    }catch(error){
      console.error("Dataset restoration failed",error);

      if(!cancelled)
        setNotice("Saved dataset could not be restored.");
    }finally{
      if(!cancelled)
        setStorageReady(true);
    }
  };

  restoreDataset();

  return ()=>{cancelled=true;};
},[]);

const summaries=useMemo(()=>summarize(rows,headers),[rows,headers]),assessments=useMemo(()=>assessRows(rows,headers),[rows,headers]),benchmark=useMemo(()=>hasRun&&benchmarkRows.length>0?runBenchmark(benchmarkRows,benchmarkHeaders,seed):null,[hasRun,benchmarkRows,benchmarkHeaders,seed]),advice=useMemo(()=>nextTestAdvice(rows,headers),[rows,headers]);
const missing=summaries.reduce((s,c)=>s+c.missing,0),missingPct=rows.length&&headers.length?missing/(rows.length*headers.length)*100:0,counts={unsafe:assessments.filter(x=>x.status==="UNSAFE").length,pass:assessments.filter(x=>x.status==="SCREENING-PASS").length,indeterminate:assessments.filter(x=>x.status==="INDETERMINATE").length};
const copy:Record<string,string[]>={
    Reports:["Evidence ready for reporting.","Generate and export comprehensive water-quality assessments."],
    "AI prediction":["Live water quality assessment.","Generate model predictions from incomplete laboratory measurements."],Overview:["A clearer picture of water safety.","Your water-quality intelligence workspace. Bring laboratory records together, understand what is missing, and make the next test count."],"Water samples":["Your sample register.","Review imported laboratory records and their transparent screening status."],"Data explorer":["See what the data is telling you.","Explore parameter coverage, distributions and missing values."],"Model lab":["Test the model, not your assumptions.","Run reproducible supervised benchmarks when a valid binary outcome is supplied."],"Test advisor":["Make the next measurement matter.","Prioritise missing laboratory tests by data coverage. This is not a validated information-gain estimate."],Geography:["Understand water quality by place.","Geographic summaries are enabled only when usable location fields exist."]};
const onFile=async(file?:File)=>{
if(!file)return;

if(!storageReady||savingDataset){
  setNotice("Dataset storage is busy. Please wait.");
  return;
}
if(!file.name.toLowerCase().endsWith(".csv")){setNotice("Please choose a CSV file.");return}if(file.size>15*1024*1024){setNotice("File is larger than 15 MB.");return}try{const p=parseWaterCsv(await file.text());
if(p.rejected){
  setErrors(p.errors);
  setNotice(p.errors.join(" | "));
  setShowUpload(false);
  return;
}

setSavingDataset(true);

try{
  await set("jd-main-dataset-v2",{
    rows:p.rows,
    headers:p.headers,
    fileName:file.name
  });

  localStorage.removeItem("jal-drishti-dataset");

}catch(error){
  console.error("Dataset saving failed",error);
  setNotice("Dataset could not be saved. Previous dataset preserved.");
  return;
}finally{
  setSavingDataset(false);
}

setRows(p.rows);setHeaders(p.headers);
setErrors(p.errors);setFileName(file.name);setHasRun(false);setNotice(`Imported ${p.rows.length} records from ${file.name}. Saved to browser database.`);setShowUpload(false)}catch{setNotice("CSV could not be read. Check its encoding and format.")}};
const exportCsv=()=>{const csv=[headers.join(","),...rows.map(r=>headers.map(h=>'"'+String(r[h]??"").replace(/"/g,'""')+'"').join(","))].join("\n"),url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"})),a=document.createElement("a");a.href=url;a.download="jal-drishti-export.csv";a.click();URL.revokeObjectURL(url)};
const card=(label:string,value:string,detail:string,Icon:React.ElementType)=><article className={styles.metricCard}><div className={styles.metricTop}><span className={styles.metricIcon}><Icon size={17}/></span><span className={styles.metricLabel}>{label}</span></div><strong>{value}</strong><p>{detail}</p></article>;
return <div className={styles.shell}>
<aside className={`${styles.sidebar} ${menuOpen?styles.sidebarOpen:""}`}><div className={styles.brand}><div className={styles.brandMark}><Droplets size={22}/></div><div><strong>jal-drishti</strong><span>WATER INTELLIGENCE</span></div><button className={styles.closeMenu} onClick={()=>setMenuOpen(false)}><X size={18}/></button></div><div className={styles.workspace}><span className={styles.workspaceIcon}><Waves size={16}/></span><div><b>Research workspace</b><small>Local session</small></div><ChevronDown size={15}/></div><div className={styles.navLabel}>WORKSPACE</div><nav className={styles.nav}>{nav.map(item=><button key={item.label} onClick={()=>{setActive(item.label);setMenuOpen(false)}} className={`${styles.navItem} ${active===item.label?styles.navActive:""}`}><item.icon size={18}/><span>{item.label}</span>{item.label==="Model lab"&&<i>ML</i>}</button>)}</nav><div className={styles.sideBottom}><div className={styles.helpCard}><div className={styles.helpIcon}><CircleHelp size={17}/></div><b>Data guidance</b><p>One row per sample; retain units, source and date fields.</p><button onClick={()=>setNotice("Use consistent units (mg/L unless stated), unique sample IDs, collection dates and source metadata. Missing values should be blank, not zero.")}>Read the data guide <ArrowRight size={13}/></button></div><div className={styles.profile}><div className={styles.avatar}>JD</div><div><b>JAL-DRISHTI</b><small>Local browser workspace</small></div></div></div></aside>
{menuOpen&&<button className={styles.scrim} onClick={()=>setMenuOpen(false)}/>}
<main className={styles.main}><header className={styles.topbar}><div className={styles.topLeft}><button className={styles.mobileMenu} onClick={()=>setMenuOpen(true)}><Menu size={20}/></button><span>Workspace</span><b>/</b><strong>{active}</strong></div><div className={styles.topActions}><div className={styles.status}><span/>{rows.length?"DATA LOADED":"SYSTEM READY"}</div><button className={styles.iconButton} onClick={()=>setNotice("No pending alerts.")}><Bell size={18}/></button><div className={styles.topAvatar}>JD</div></div></header>
<div className={styles.content} key={active}><div className={styles.headingRow}><div><div className={styles.eyebrow}><span className={styles.eyebrowLine}/>{active==="Overview"?"WATER QUALITY OBSERVATORY":"JAL-DRISHTI / "+active.toUpperCase()}</div><h1>{copy[active][0]}</h1><p className={styles.subtitle}>{copy[active][1]}</p></div><button className={styles.primaryButton} onClick={()=>setShowUpload(true)}><CloudUpload size={17}/> Import dataset</button></div>
{notice&&<div className={styles.notice}><span>{notice}</span><button onClick={()=>setNotice("")}><X size={15}/></button></div>}
{!rows.length?<><section className={styles.hero}><div className={styles.heroText}><div className={styles.heroTag}><Sparkles size={13}/> THE WATER QUALITY OBSERVATORY</div><h2>Better evidence.<br/><em>Safer decisions.</em></h2><p>Import laboratory records to profile missingness, screen against reference limits, and benchmark ML models without hiding uncertainty.</p><div className={styles.heroButtons}><button onClick={()=>setShowUpload(true)} className={styles.heroButton}>Start with your data <ArrowRight size={16}/></button><button className={styles.textButton} onClick={()=>setActive("Model lab")}>Explore the model lab</button></div></div><div className={styles.heroArt}><div className={`${styles.orbit} ${styles.orbitOne}`}/><div className={`${styles.orbit} ${styles.orbitTwo}`}/><div className={styles.waterOrb}><div className={styles.orbShine}/><Droplets size={56}/></div><div className={`${styles.floatCard} ${styles.floatTop}`}><span className={styles.floatDot}/><div><b>Evidence first</b><small>Source-attributed records</small></div></div><div className={`${styles.floatCard} ${styles.floatBottom}`}><div className={styles.miniBars}><i/><i/><i/><i/><i/><i/></div><div><b>Missingness-aware</b><small>Transparent analysis</small></div></div><div className={styles.artCaption}>FIELD DATA <span>•</span> SCIENTIFIC CLARITY</div></div><div className={styles.heroDecor}>JAL / 01</div></section><section className={styles.lowerGrid}><article className={styles.panel}><div className={styles.panelHead}><div><span className={styles.sectionKicker}>WORKFLOW</span><h3>From raw records to evidence</h3></div></div><div className={styles.steps}><div className={styles.step}><span className={styles.stepNum}>01</span><div><b>Import CSV records</b><p>Validate columns and inspect data quality.</p></div></div><div className={styles.step}><span className={styles.stepNum}>02</span><div><b>Explore missingness</b><p>Review coverage, summary statistics and outliers.</p></div></div><div className={styles.step}><span className={styles.stepNum}>03</span><div><b>Run model experiments</b><p>Compare holdout metrics when labels are available.</p></div></div></div></article><article className={styles.panel}><div className={styles.panelHead}><div><span className={styles.sectionKicker}>OFFICIAL DATA</span><h3>Trusted starting points</h3></div></div><p className={styles.sourceIntro}>Chemistry records do not automatically include independently validated potability labels.</p><a className={styles.sourceLink} href="https://nwdp.nwic.gov.in/" target="_blank" rel="noreferrer"><span><b>National Water Data Portal</b><small>CGWB water-quality datasets</small></span><ArrowRight size={15}/></a><a className={styles.sourceLink} href="https://cgwb.gov.in/" target="_blank" rel="noreferrer"><span><b>Central Ground Water Board</b><small>Official monitoring and reports</small></span><ArrowRight size={15}/></a></article></section></>:<>
<div className={styles.sectionHeading}><div><span className={styles.sectionKicker}>DATASET OVERVIEW</span><h3>{fileName}</h3></div><button className={styles.secondaryAction} onClick={exportCsv}><ArrowDownToLine size={15}/> Export CSV</button></div>
<section className={styles.metrics}>{card("RECORDS LOADED",String(rows.length),"Rows parsed from the selected CSV",FileSpreadsheet)}{card("PARAMETERS",String(headers.length),"Columns detected",Database)}{card("MISSING CELLS",missing.toLocaleString(),missingPct.toFixed(1)+"% of all cells",ShieldAlert)}{card("MODEL EXPERIMENTS",hasRun?String(benchmark?.experiments.length??0):"Not run",hasRun?"Seeded holdout evaluation":"Run the model lab",BrainCircuit)}</section>
{active==="Overview"&&
      <Suspense fallback={<div className={styles.emptyState}>Loading workspace...</div>}><Analytics rows={rows} summaries={summaries}
        counts={counts} mode="overview"/></Suspense>}
    {active==="Overview"&&<section className={styles.lowerGrid}><article className={styles.panel}><div className={styles.panelHead}><div><span className={styles.sectionKicker}>SCREENING SUMMARY</span><h3>Evidence status counts</h3></div></div><div className={styles.resultTiles}><div><b>{counts.unsafe}</b><span>UNSAFE flags</span></div><div><b>{counts.pass}</b><span>Screening pass*</span></div><div><b>{counts.indeterminate}</b><span>Indeterminate</span></div></div><p className={styles.sourceIntro}>*Screening pass is not a certification of potability.</p></article><article className={styles.panel}><div className={styles.panelHead}><div><span className={styles.sectionKicker}>DATA QUALITY</span><h3>Completeness profile</h3></div></div>{summaries.slice(0,7).map(s=><div className={styles.barRow} key={s.name}><span>{s.name}</span><div><i style={{width:(100-s.missingPct)+"%"}}/></div><b>{(100-s.missingPct).toFixed(0)}%</b></div>)}</article></section>}
{active==="Data explorer"&&
      <Suspense fallback={<div className={styles.emptyState}>Loading workspace...</div>}><Analytics rows={rows} summaries={summaries}
        counts={counts} mode="explorer"/></Suspense>}
    {active==="Data explorer"&&<section className={styles.panel}><div className={styles.panelHead}><div><span className={styles.sectionKicker}>PARAMETER PROFILE</span><h3>Summary statistics and missingness</h3></div></div><div className={styles.tableWrap}><table className={styles.dataTable}><thead><tr>{["Column","Present","Missing","Missing %","Mean","Minimum","Maximum"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{summaries.map(s=><tr key={s.name}><td>{s.name}</td><td>{s.present}</td><td>{s.missing}</td><td>{s.missingPct.toFixed(1)}%</td><td>{fmt(s.mean)}</td><td>{fmt(s.min)}</td><td>{fmt(s.max)}</td></tr>)}</tbody></table></div></section>}

{active==="Water samples"&&
  <Suspense fallback={<div className={styles.emptyState}>Loading workspace...</div>}><SampleExplorer rows={rows} headers={headers}/></Suspense>}
{active==="Model lab"&&<section className={styles.panel}><div className={styles.panelHead}><div><span className={styles.sectionKicker}>SUPERVISED ML BENCHMARK</span><h3>Logistic-regression baseline</h3></div><button className={styles.primaryButton} onClick={()=>setHasRun(true)}><BrainCircuit size={16}/> Run benchmark</button></div><p className={styles.sourceIntro}>Seeded 80/20 holdout. Three missing-data strategies compared against a complete-case baseline. Binary Potability/label/target required. Standards-derived labels are not independent ground truth.</p><label className={styles.seedControl}>Random seed <input type="number" value={seed} onChange={e=>{setSeed(Number(e.target.value)||42);setHasRun(false)}}/></label>{!benchmark?<div className={styles.emptyState}>Run the benchmark to evaluate labelled records.</div>:<><p className={styles.sourceIntro}>{benchmark.labelNote}</p>{benchmark.experiments.length===0?<div className={styles.emptyState}>No valid supervised experiment could be run.</div>:<div className={styles.tableWrap}><table className={styles.dataTable}><thead><tr>{["Method","Evaluated","Accuracy","Precision","Unsafe recall","F1","Specificity"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{benchmark.experiments.map(e=><tr key={e.method}><td>{e.method}</td><td>{e.evaluated}</td><td>{fmt(e.metrics?.accuracy??null)}</td><td>{fmt(e.metrics?.precision??null)}</td><td>{fmt(e.metrics?.recall??null)}</td><td>{fmt(e.metrics?.f1??null)}</td><td>{fmt(e.metrics?.specificity??null)}</td></tr>)}</tbody></table></div>}{benchmark.curve.length>0&&<><h4>Recall under simulated missingness</h4><div className={styles.curveGrid}>{benchmark.curve.map(p=><div key={p.missingPct}><b>{p.recall===null?"—":(p.recall*100).toFixed(0)+"%"}</b><span>{p.missingPct}% masked</span></div>)}</div></>}</>}</section>}
{active==="Model lab"&&benchmark&&
    benchmark.experiments.length>0&&
    <Suspense fallback={<div className={styles.emptyState}>Loading workspace...</div>}><ModelCharts experiments={benchmark.experiments}
    curve={benchmark.curve}/></Suspense>}
    

{active==="Model lab"&&
  <Suspense fallback={<div className={styles.emptyState}>Loading workspace...</div>}><div className={styles.panel}>
  <strong>ML benchmark dataset</strong>
  <p className={styles.sourceIntro}>
    {benchmarkError || (
      benchmarkRows.length
      ? benchmarkRows.length+" labeled benchmark records loaded. Punjab field data remains separate."
      : "Loading benchmark dataset..."
    )}
  </p>
</div><ModelDiagnostics
    key={fileName+":"+rows.length+":"+seed}
    rows={benchmarkRows}
    headers={benchmarkHeaders}
    seed={seed}
  /></Suspense>}
{active==="AI prediction"&&
    <Suspense fallback={<div className={styles.emptyState}>Loading workspace...</div>}><div className={styles.panel}>
  <strong>ML benchmark dataset</strong>
  <p className={styles.sourceIntro}>
    {benchmarkError || (
      benchmarkRows.length
      ? benchmarkRows.length+" labeled benchmark records loaded. Punjab field data remains separate."
      : "Loading benchmark dataset..."
    )}
  </p>
</div><Predictor rows={benchmarkRows} headers={benchmarkHeaders}/></Suspense>}
    {active==="Test advisor"&&
  <Suspense fallback={<div className={styles.emptyState}>Loading workspace...</div>}><TestAdvisor rows={rows} headers={headers}/></Suspense>}
{active==="Reports"&&
    <Suspense fallback={<div className={styles.emptyState}>Loading workspace...</div>}><Reports rows={rows} headers={headers}/></Suspense>}
    {active==="Geography"&&<section className={styles.panel}>
  <div className={styles.panelHead}>
    <div>
      <span className={styles.sectionKicker}>
        GEOSPATIAL INTELLIGENCE
      </span>
      <h3>Regional water quality observatory</h3>
    </div>
    <MapPinned size={22}/>
  </div>
  <Suspense fallback={<div className={styles.emptyState}>Loading workspace...</div>}><WaterMap rows={rows}/></Suspense>
</section>}
{errors.length>0&&<section className={styles.panel}><h3>Import warnings</h3>{errors.map((e,i)=><p key={i} className={styles.sourceIntro}>{e}</p>)}</section>}
</>}
<footer className={styles.footer}><span>JAL-DRISHTI <i>•</i> WATER QUALITY INTELLIGENCE</span><span>Screening support, not a drinking-water certification.</span></footer></div></main>
{showUpload&&<div className={styles.modalBackdrop} onMouseDown={e=>{if(e.target===e.currentTarget)setShowUpload(false)}}><section className={styles.modal} role="dialog" aria-modal="true"><div className={styles.modalTop}><div className={styles.modalIcon}><CloudUpload size={21}/></div><button className={styles.iconButton} onClick={()=>setShowUpload(false)}><X size={18}/></button></div><span className={styles.sectionKicker}>DATA INGESTION</span><h2>Bring your water data in.</h2><p>Choose a CSV containing one sample per row. Blank cells are treated as missing, not as zero.</p><label className={styles.dropzone}><input type="file" accept=".csv,text/csv" onChange={e=>onFile(e.target.files?.[0])}/><span className={styles.uploadGlyph}><CloudUpload size={25}/></span><b>Choose a CSV file</b><small>CSV · up to 15 MB · processed in this browser</small></label><div className={styles.modalActions}><button className={styles.cancelButton} onClick={()=>setShowUpload(false)}>Cancel</button></div><div className={styles.privacyNote}><ShieldCheck size={14}/> Imported records stay in this browser session; no server upload is performed.</div></section></div>}
</div>}