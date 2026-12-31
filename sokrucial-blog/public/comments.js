(() => {
  const wrap=document.querySelector('.google-signin'); if(!wrap) return;
  const form=wrap.closest('form'); const clientId=wrap.dataset.clientId; const radio=form.querySelector('input[value="google"]'); const credential=form.querySelector('[name="credential"]');
  if(!clientId){wrap.querySelector('small').textContent='Google sign-in is not configured; anonymous comments are available.'; return;}
  const render=()=>{ if(!clientId){wrap.querySelector('small').textContent='Google sign-in is not configured; anonymous comments are available.'; return; } if(!window.google?.accounts?.id) return; window.google.accounts.id.initialize({client_id:clientId,callback:response=>{credential.value=response.credential;radio.checked=true;}}); window.google.accounts.id.renderButton(document.getElementById('google-signin-button'),{theme:'outline',size:'large',text:'signin_with'}); };
  let attempts=0; const wait=()=>{if(window.google?.accounts?.id) render(); else if(attempts++<30) setTimeout(wait,150); else wrap.querySelector('small').textContent='Google sign-in did not load. You can still comment anonymously.';}; wait();
  form.addEventListener('submit',e=>{if(radio.checked&&!credential.value){e.preventDefault();alert('Please complete Google sign-in, or choose the anonymous option.');}});
  form.querySelectorAll('input[name="identity"]').forEach(r=>r.addEventListener('change',()=>{if(r.value==='anonymous')credential.value='';}));
})();
