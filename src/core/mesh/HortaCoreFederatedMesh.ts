/** N01-owned server/CLI consumer of the existing Mesh and canonical HortaCore.
 * No second state service; caller supplies its process-local authority.
 * This read-only probe verifies circulation, not business execution or durability.
 */
import { HortaCore, hortaCore, type HortaRelationCycle } from '../hortaCore';
import { HortaCoreMeshBridge } from './HortaCoreMeshBridge';
import { SoulMeshHttpTransport } from './SoulMeshHttpTransport';
import { createSoulMeshMessage, SOUL_NUCLEI, type SoulNucleus, type SoulMeshMessage } from './SoulMeshProtocol';
import { requestSara } from '../../../scripts/sara-federation.mjs';

type Peer = Exclude<SoulNucleus,'N01'>;
export interface HortaPeerEvidence {
  peer: SoulNucleus|'SARA'; status:'LOCAL_AUTHORITY'|'VERIFIED_ROUND_TRIP'|'BLOCKED_OR_FAILED';
  correlationId?: string; relation?: HortaRelationCycle; detail?: string;
  transport?:'MESH_HTTP_HMAC'|'MESH_SARA_BEARER_BRIDGE'; assessment?: unknown; pingIdentityEvidence?:string;
  production:'NOT_DEMONSTRATED'; durability:'NOT_ESTABLISHED';
}
export class HortaCoreFederatedMesh {
  constructor(private readonly state:HortaCore=hortaCore) {}
  async probePeer(peer:Peer,baseUrl:string,secret:string,token?:string):Promise<HortaPeerEvidence>{
    const base={peer,production:'NOT_DEMONSTRATED' as const,durability:'NOT_ESTABLISHED' as const,transport:'MESH_HTTP_HMAC' as const};
    if(!baseUrl)return {...base,status:'BLOCKED_OR_FAILED',detail:'MESH_PEER_URL_NOT_CONFIGURED'};
    const message=createSoulMeshMessage({source:'N01',target:peer,kind:'request',capability:'mesh.ping',payload:{from:'N01',purpose:'hortacore-link-evidence'},correlationId:crypto.randomUUID()});
    const bridge=new HortaCoreMeshBridge(this.state);
    let receipt:unknown,received:SoulMeshMessage|undefined;
    try{
      const endpoint=baseUrl.replace(/\/$/,'')+(baseUrl.replace(/\/$/,'').endsWith('/api/soul-mesh')?'':'/api/soul-mesh');
      const transport=new SoulMeshHttpTransport(endpoint,{strictPeer:peer,hmacSecret:secret,retries:0,timeoutMs:5000,headers:token?{authorization:'Bearer '+token}:{}});
      transport.onMessage(msg=>{received=msg;bridge.onReceive(msg);});
      receipt=bridge.beforeSend(message);
      await transport.send(message);bridge.afterSend(message,receipt);receipt=undefined;
      const response=received as SoulMeshMessage|undefined;
      const payload=response?.payload as {ok?:boolean;nucleus?:string;handler?:string;echoed?:{from?:string;purpose?:string}}|undefined;
      // N03's pinned native handler returns an exact handler identity + echo, not nucleus.
      const nativeN03=peer==='N03'&&payload?.handler==='N03.mesh.ping'&&payload.echoed?.from==='N01'&&payload.echoed?.purpose==='hortacore-link-evidence';
      const pingIdentityEvidence=payload?.nucleus===peer?'AUTHENTICATED_NUCLEUS_PAYLOAD':nativeN03?'AUTHENTICATED_N03_HANDLER_AND_REQUEST_ECHO':undefined;
      const relation=this.state.getRelationCycle('N01',peer,message.correlationId);
      if(response?.kind!=='response'||payload?.ok!==true||!pingIdentityEvidence||relation.fruit.state!=='RECIPROCAL_COMPLETED')
        return {...base,status:'BLOCKED_OR_FAILED',correlationId:message.correlationId,relation,detail:'MESH_PING_IDENTITY_OR_FRUIT_UNCONFIRMED'};
      return {...base,status:'VERIFIED_ROUND_TRIP',correlationId:message.correlationId,relation,pingIdentityEvidence};
    }catch(error){
      if(receipt)bridge.afterSend(message,receipt,error);
      return {...base,status:'BLOCKED_OR_FAILED',correlationId:message.correlationId,relation:this.state.getRelationCycle('N01',peer,message.correlationId),detail:error instanceof Error?error.message:String(error)};
    }
  }

  async probeSara(proposal?:Record<string,unknown>):Promise<HortaPeerEvidence>{
    const base={peer:'SARA' as const,production:'NOT_DEMONSTRATED' as const,durability:'NOT_ESTABLISHED' as const,transport:'MESH_SARA_BEARER_BRIDGE' as const};
    const correlationId=crypto.randomUUID();
    const cap=proposal?'sara.hortacore.assess@1.0.0':'sara.capabilities';
    let pulse:ReturnType<HortaCore['beginVascularPulse']>|undefined;
    try{
      this.state.ensureFunctionalLink('N01','SARA',{direction:'outbound',role:'mesh-sara-service-bridge'});
      pulse=this.state.beginVascularPulse({source:'N01',target:'SARA',bytes:new TextEncoder().encode(JSON.stringify(proposal??{})).length,correlationId,kind:'request',capability:cap});
      const reply=await requestSara(cap,proposal?{proposal}:{},correlationId,{requireCorrelationEvidence:true,explicitAssessment:Boolean(proposal)});
      if(reply.correlationVerified!==true||reply.correlationId!==correlationId||reply.provider!=='SARA')throw new Error('SARA_RECEIPT_UNCONFIRMED');
      const body=reply.payload;
      // Natural SARA protocol, not a fabricated seven-nucleus Mesh envelope.
      if(proposal){
        if(body.operation!=='hortacore_assess'||body.authority!=='AeternumChimeraBridge'||body.correlation_id!==correlationId||body.assessment?.status!=='FUSED_REAL'||!body.assessment?.eru_snapshot?.hash)
          throw new Error('SARA_ASSESSMENT_EVIDENCE_INVALID');
      }else if(body.service!=='SARA'||body.identity?.node_id!=='SARA'||body.ready!==true||!body.operations?.includes('sara.hortacore.assess@1.0.0'))
        throw new Error('SARA_HORTACORE_CAPABILITY_UNCONFIRMED');
      this.state.completeVascularPulse(pulse.id,'completed');pulse=undefined;
      this.state.ensureFunctionalLink('SARA','N01',{direction:'inbound',role:'mesh-sara-service-bridge'});
      const inbound=this.state.beginVascularPulse({source:'SARA',target:'N01',direction:'inbound',bytes:new TextEncoder().encode(JSON.stringify(body)).length,correlationId,kind:'response',capability:cap});
      this.state.completeVascularPulse(inbound.id,'completed');
      const relation=this.state.getRelationCycle('N01','SARA',correlationId);
      return {...base,status:relation.fruit.state==='RECIPROCAL_COMPLETED'?'VERIFIED_ROUND_TRIP':'BLOCKED_OR_FAILED',correlationId,relation,
        ...(proposal?{assessment:{authority:body.authority,governanceAccepted:body.assessment.governance?.accepted,eruSnapshotHash:body.assessment.eru_snapshot.hash,quantumCompute:body.assessment.quantum_compute?.status}}:{})};
    }catch(error){
      if(pulse)this.state.completeVascularPulse(pulse.id,'failed',error instanceof Error?error.message:String(error));
      return {...base,status:'BLOCKED_OR_FAILED',correlationId,relation:this.state.getRelationCycle('N01','SARA',correlationId),detail:error instanceof Error?error.message:String(error)};
    }
  }

  async probeAll(config:{endpoints:Partial<Record<Peer,string>>;secret:string;token?:string;saraProposal?:Record<string,unknown>}):Promise<HortaPeerEvidence[]> {
    const results:HortaPeerEvidence[]=[{peer:'N01',status:'LOCAL_AUTHORITY',production:'NOT_DEMONSTRATED',durability:'NOT_ESTABLISHED'}];
    for(const peer of SOUL_NUCLEI.filter((n):n is Peer=>n!=='N01'))results.push(await this.probePeer(peer,config.endpoints[peer]??'',config.secret,config.token));
    results.push(await this.probeSara(config.saraProposal));
    return results;
  }
}
