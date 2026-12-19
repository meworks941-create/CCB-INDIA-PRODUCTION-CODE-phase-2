import {BrandHeading,PublicLinks} from './brand'

export function InstagramEntry({busy,notice,connect}:{busy:boolean;notice:string;connect:()=>void}){
 return <section className="ccb-connect" aria-labelledby="connect-heading">
  <BrandHeading/>
  <span className="instagram-glyph" aria-hidden="true">
    <svg viewBox="0 0 24 24" width="31" height="31" fill="none" stroke="currentColor" strokeWidth="1.9">
     <rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/>
     <circle cx="17.3" cy="6.8" r="1.15" fill="currentColor" stroke="none"/>
    </svg>
  </span>
  <h1 id="connect-heading">Your Instagram insights</h1>
  <p>Connect your professional account to see followers, reach and engagement.</p>
  <button className="small-button primary" type="button" aria-busy={busy} disabled={busy} onClick={connect}>
   {busy?'Connecting…':'Connect Instagram'}
  </button>
  <small>Read-only access · No posting or DMs</small>
  {notice&&<p role="status">{notice}</p>}
  <PublicLinks/>
 </section>
}
