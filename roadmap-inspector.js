(function(){'use strict';
 const list=document.querySelector('.phase-inventory');if(!list)return;
 [...list.children].forEach((li,i)=>{const label=li.querySelector('strong'),body=li.querySelector('p');if(!label||!body)return;
 const button=document.createElement('button');button.type='button';button.textContent='Phase '+(i+1)+' · '+label.textContent;
 button.className='phase-inspect';button.setAttribute('aria-controls','phase-detail-'+i);button.setAttribute('aria-expanded',String(i===0));
 body.id='phase-detail-'+i;body.hidden=i!==0;label.replaceWith(button);
 button.addEventListener('click',()=>{body.hidden=!body.hidden;button.setAttribute('aria-expanded',String(!body.hidden));});});
})();
