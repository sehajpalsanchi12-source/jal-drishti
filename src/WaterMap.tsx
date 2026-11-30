import {useMemo,useState,useEffect} from "react";
import {
  MapContainer,TileLayer,CircleMarker,Popup,useMap
} from "react-leaflet";
import {MapPinned} from "lucide-react";
import {
  assessRows,type WaterRow
} from "./waterAnalysis";
import "leaflet/dist/leaflet.css";
import styles from "./App.module.css";

const get=(r:WaterRow,names:string[])=>{
  const key=Object.keys(r).find(k=>
    names.includes(k.toLowerCase().replace(/[^a-z0-9]/g,""))
  );
  return key?r[key]:null;
};

const coordinate=(v:unknown)=>{
  if(v===null||v===undefined||String(v).trim()==="")
    return NaN;
  return Number(v);
};

function FitMap({points}:{points:[number,number][]}){
  const map=useMap();

  useEffect(()=>{
    if(points.length===1)
      map.setView(points[0],10);
    else if(points.length>1)
      map.fitBounds(points,{padding:[35,35],maxZoom:11});
  },[map,points]);

  return null;
}

export default function WaterMap({rows}:{rows:WaterRow[]}){


  const [state,setState]=useState("ALL");
  const [district,setDistrict]=useState("ALL");
  const [status,setStatus]=useState("ALL");

  const source=rows;

  useEffect(()=>{
    setState("ALL");
    setDistrict("ALL");
    setStatus("ALL");

    try{
      localStorage.removeItem("jd-geo-rows");
      localStorage.removeItem("jd-geo-name");
    }catch{}
  },[rows]);

  const points=useMemo(()=>{
    const headers=Object.keys(source[0]??{});
    const assessments=assessRows(source,headers);

    return source.map((r,i)=>({
      id:i,
      lat:coordinate(get(r,["latitude","lat"])),
      lon:coordinate(get(r,["longitude","lon","lng","long"])),
      station:String(get(r,["station","stationname","sampleid","village"])??`Sample ${i+1}`),
      state:String(get(r,["state","statename"])??"Unknown"),
      district:String(get(r,["district","districtname"])??"Unknown"),
      status:assessments[i].status,
      violations:assessments[i].violations
    })).filter(p=>
      Number.isFinite(p.lat)&&
      Number.isFinite(p.lon)&&
      Math.abs(p.lat)<=90&&
      Math.abs(p.lon)<=180
    );
  },[source]);

  const states=[...new Set(points.map(p=>p.state))].sort();

  const districts=[...new Set(points
    .filter(p=>state==="ALL"||p.state===state)
    .map(p=>p.district))].sort();

  const filtered=useMemo(()=>points.filter(p=>
    (state==="ALL"||p.state===state)&&
    (district==="ALL"||p.district===district)&&
    (status==="ALL"||p.status===status)
  ),[points,state,district,status]);

  const bounds=useMemo(
    ()=>filtered.map(p=>[p.lat,p.lon] as [number,number]),
    [filtered]
  );

  const color=(s:string)=>
    s==="UNSAFE"?"#c65b4b":
    s==="SCREENING-PASS"?"#329578":"#d6a64d";

  return <>

    
    <p className={styles.sourceIntro}>
      Source: Main imported dataset
      — automatically synchronized
    </p>

    <div className={styles.geoStats}>
      {[
        ["Mapped samples",points.length],
        ["States",states.length],
        ["Visible samples",filtered.length],
        ["Unsafe flags",filtered.filter(p=>p.status==="UNSAFE").length]
      ].map(([label,value])=>
        <div key={label}>
          <small>{label}</small>
          <strong>{value}</strong>
        </div>
      )}
    </div>

    <div className={styles.geoToolbar}>

      <select className={styles.chartSelect}
        value={state}
        onChange={e=>{
          setState(e.target.value);
          setDistrict("ALL");
        }}>
        <option value="ALL">All states</option>
        {states.map(s=><option key={s}>{s}</option>)}
      </select>

      <select className={styles.chartSelect}
        value={district}
        onChange={e=>setDistrict(e.target.value)}>
        <option value="ALL">All districts</option>
        {districts.map(d=><option key={d}>{d}</option>)}
      </select>

      <select className={styles.chartSelect}
        value={status}
        onChange={e=>setStatus(e.target.value)}>
        <option value="ALL">All statuses</option>
        <option value="UNSAFE">Unsafe flags</option>
        <option value="SCREENING-PASS">Screening pass</option>
        <option value="INDETERMINATE">Indeterminate</option>
      </select>

    </div>

    <div className={styles.geoMap}>
      <MapContainer
        center={[22.5,79]}
        zoom={5}
        style={{height:"100%",width:"100%"}}>

        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>

        <FitMap points={bounds}/>

        {filtered.map(p=>
          <CircleMarker
            key={p.id}
            center={[p.lat,p.lon]}
            radius={8}
            pathOptions={{
              color:color(p.status),
              fillColor:color(p.status),
              fillOpacity:.8,
              weight:2
            }}>
            <Popup>
              <strong>{p.station}</strong>
              <p>{p.district}, {p.state}</p>
              <b>{p.status}</b>
              <p>{p.lat.toFixed(5)}, {p.lon.toFixed(5)}</p>
              {p.violations.map(v=>
                <p key={v}>{v}</p>
              )}
            </Popup>
          </CircleMarker>
        )}

      </MapContainer>
    </div>

    <div className={styles.geoLegend}>
      {[
        ["Unsafe flags","#c65b4b"],
        ["Screening pass","#329578"],
        ["Indeterminate","#d6a64d"]
      ].map(([label,c])=>
        <span key={label}>
          <i style={{background:c}}/>{label}
        </span>
      )}
    </div>

    {!points.length&&
      <div className={styles.emptyState}>
        <MapPinned size={20}/>
        <p>No valid geographic coordinates found.</p>
        The main dataset must contain valid latitude and longitude.
      </div>
    }

    <p className={styles.sourceIntro}>
      Only recorded coordinates are mapped.
      Screening flags are not certified potability results.
    </p>

  </>;
}
