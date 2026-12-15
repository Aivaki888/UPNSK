const $ = (s,root=document)=>root.querySelector(s);
const api = async (url,options={}) => {
  const response=await fetch("/api"+url,{credentials:"same-origin",headers:{"Content-Type":"application/json",...(options.headers||{})},...options});
  const data=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(data.error||"Ошибка запроса");
  return data;
};
let user=null, registerMode=false, selected=null;
function message(el,text){el.textContent=text;el.classList.remove("hidden");}
function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function loadDesigns(){
  const {designs}=await api("/designs");
  $("#designs").innerHTML=designs.map(d=>`<article class="panel design"><img src="/${escapeHtml(d.image_path)}" alt=""><span class="pill">${escapeHtml(d.category)}</span><h3>${escapeHtml(d.title)}</h3><p class="muted">${escapeHtml(d.description)}</p><div class="row"><span class="price">от ${Number(d.price_base).toLocaleString("ru-RU")} ₽</span><button data-order="${d.id}">Выбрать</button></div></article>`).join("")||'<div class="panel">Пока нет доступных дизайнов.</div>';
}
function renderUser(){
  $("#accountLink").textContent=user?user.name:"Войти";
  $("#authStatus").textContent=user?`Вы вошли как ${user.email}. Сертификаты будут сохранены в вашем аккаунте.`:"Войдите, чтобы создавать сертификаты и сохранять избранное.";
  $("#authTitle").textContent=user?"Ваш аккаунт":"Вход или регистрация";
  $("#authForm").classList.toggle("hidden",!!user);
  $("#logout").classList.toggle("hidden",!user);
}
async function loadMe(){const data=await api("/auth/me");user=data.user;renderUser();}
$("#registerMode").addEventListener("click",()=>{registerMode=!registerMode;$("#authForm [name=name]").classList.toggle("hidden",!registerMode);$("#authForm button[type=submit]").textContent=registerMode?"Зарегистрироваться":"Войти";$("#registerMode").textContent=registerMode?"Назад ко входу":"Создать аккаунт";});
$("#authForm").addEventListener("submit",async e=>{e.preventDefault();const f=new FormData(e.currentTarget);const body=Object.fromEntries(f.entries());try{const data=await api(registerMode?"/auth/register":"/auth/login",{method:"POST",body:JSON.stringify(body)});user=data.user;renderUser();message($("#authMessage"),"Готово! Вы вошли в аккаунт.");}catch(err){message($("#authMessage"),err.message);}});
$("#logout").addEventListener("click",async()=>{await api("/auth/logout",{method:"POST"});user=null;renderUser();});
$("#designs").addEventListener("click",e=>{const btn=e.target.closest("[data-order]");if(!btn)return;selected=Number(btn.dataset.order);const design=btn.closest(".design");$("#selectedDesign").textContent=design.querySelector("h3").textContent;$("#orderForm [name=design_id]").value=selected;$("#orderSection").classList.remove("hidden");$("#orderSection").scrollIntoView({behavior:"smooth"});});
$("#orderForm").addEventListener("submit",async e=>{e.preventDefault();if(!user){message($("#orderMessage"),"Сначала войдите в аккаунт ниже.");$("#account").scrollIntoView({behavior:"smooth"});return;}const body=Object.fromEntries(new FormData(e.currentTarget).entries());body.design_id=Number(body.design_id);body.amount=Number(body.amount);try{const data=await api("/certificates",{method:"POST",body:JSON.stringify(body)});message($("#orderMessage"),"Сертификат создан! Код: "+data.certificate_code);e.currentTarget.reset();}catch(err){message($("#orderMessage"),err.message);}});
(async()=>{try{await loadDesigns();await loadMe();}catch(err){$("#designs").innerHTML='<div class="panel">Не удалось загрузить данные: '+escapeHtml(err.message)+'. Проверьте подключение MySQL и выполните sql/schema.sql.</div>';}})();