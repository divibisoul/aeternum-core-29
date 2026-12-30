// N01 local, ephemeral HORA lexical projection. No persistence or network.
// Uses the original pinned hora_graph_core library, linked at build time.
use hora_graph_core::{DedupConfig, HoraConfig, HoraCore};
use std::collections::{HashMap, HashSet};
use std::io::{self, Read};

const MAX_INPUT: usize = 1024 * 1024;
const MAX_RECORDS: usize = 150;

fn unhex(s: &str) -> Result<String, String> {
    if s.len() % 2 != 0 || !s.bytes().all(|v| v.is_ascii_hexdigit()) {
        return Err("invalid hex text".into());
    }
    let bytes = (0..s.len()).step_by(2)
        .map(|i| u8::from_str_radix(&s[i..i+2],16).map_err(|_|"invalid hex".to_string()))
        .collect::<Result<Vec<_>,_>>()?;
    String::from_utf8(bytes).map_err(|_|"invalid UTF-8".into())
}

fn run() -> Result<(), String> {
    let mut request = String::new();
    io::stdin().take((MAX_INPUT+1) as u64).read_to_string(&mut request).map_err(|e|e.to_string())?;
    if request.len()>MAX_INPUT { return Err("input too large".into()); }
    let mut lines=request.lines();
    let head=lines.next().ok_or("header required")?.split('\t').collect::<Vec<_>>();
    if head.len()!=3 || head[0]!="SOUL_HORA/1" { return Err("invalid contract".into()); }
    let limit=head[1].parse::<usize>().map_err(|_|"invalid limit")?;
    if limit==0 || limit>50 { return Err("limit out of range".into()); }
    let query=unhex(head[2])?;
    if query.trim().is_empty() || query.len()>512 { return Err("invalid query".into()); }
    // The HORA default deduplicates similar names; distinct SOUL source
    // identities may have equal text, so this projection disables dedup.
    let mut graph=HoraCore::new(HoraConfig{embedding_dims:0,dedup:DedupConfig::disabled()}).map_err(|e| e.to_string())?;
    let mut ids=HashMap::new(); let mut seen=HashSet::new();
    for line in lines {
        let (id, content)=line.split_once('\t').ok_or("invalid record")?;
        let index=id.parse::<usize>().map_err(|_|"invalid record id")?;
        if ids.len()>=MAX_RECORDS || !seen.insert(index) { return Err("record limits or duplicated id".into()); }
        let text=unhex(content)?;
        if text.trim().is_empty() || text.len()>4096 { return Err("invalid content".into()); }
        let native_id=graph.add_entity("soul-eligible-record",&text,None,None).map_err(|e|e.to_string())?;
        if ids.insert(native_id,index).is_some() { return Err("provider identity collapsed".into()); }
    }
    let hits=graph.text_search(&query,limit).map_err(|e|e.to_string())?;
    println!("SOUL_HORA/1");
    for hit in hits {
        let idx=ids.get(&hit.entity_id).ok_or("provider returned alien identity")?;
        if !hit.score.is_finite() { return Err("nonfinite score".into()); }
        println!("{}\t{}",idx,hit.score);
    }
    Ok(())
}
fn main(){
    if let Err(e)=run(){eprintln!("HORA_PROJECTION_FAILED: {}",e);std::process::exit(2)}
}
