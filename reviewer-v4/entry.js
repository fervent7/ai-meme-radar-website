'use strict';
document.getElementById('scan').addEventListener('submit',event=>{
 event.preventDefault();
 const address=document.getElementById('address').value.trim(),valid=window.RadarUnifiedSearch.valid;
 const chain=valid('solana',address)?'solana':valid('ethereum',address)?'auto':null;
 const note=document.getElementById('status');
 if(!chain){note.textContent='Enter a valid Solana mint or EVM token contract.';return;}
 try{
  sessionStorage.setItem('radar.staging.next.v1',JSON.stringify({address,chain,at:Date.now()}));
  note.textContent='Opening authenticated research…';
  location.assign('/frontend-v4-review/pages/terminal.html');
 }catch{note.textContent='Browser storage is disabled. Open the terminal and enter the address there.';}
});
