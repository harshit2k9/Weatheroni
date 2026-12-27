const $ = (id) => document.getElementById(id);
const form = $("searchForm"), input = $("cityInput"), searchButton = $("searchButton");
let currentData = null, fahrenheit = false, suggestions = [], activeSuggestion = -1, debounceTimer, lookupController;
const symbols = (code, isDay = 1) => {
  if (code === 0) return isDay ? "☀️" : "🌙";
  if ([1,2].includes(code)) return isDay ? "🌤️" : "☁️";
  if (code === 3) return "☁️";
  if ([45,48].includes(code)) return "🌫️";
  if ([51,53,55,56,57].includes(code)) return "🌦️";
  if ([61,63,65,66,67,80,81,82].includes(code)) return "🌧️";
  if ([71,73,75,77,85,86].includes(code)) return "❄️";
  if ([95,96,99].includes(code)) return "⛈️";
  return "🌡️";
};
const temp = (value) => Math.round(fahrenheit ? value * 9 / 5 + 32 : value);
const degree = () => fahrenheit ? "°F" : "°C";
const direction = (degrees) => ["N","NE","E","SE","S","SW","W","NW"][Math.round(degrees / 45) % 8];
// Open-Meteo returns timezone-local timestamps without an offset. Treat those
// wall-clock values as UTC before formatting them in the forecast location's zone.
const parseWeatherTime = (value) => {
  if (value instanceof Date) return value;
  const text = String(value);
  return new Date(/[zZ]|[+-]\\d{2}:?\\d{2}$/.test(text) ? text : text.replace(" ", "T") + "Z");
};
const localDate = (value, options) => new Intl.DateTimeFormat(undefined, { timeZone: currentData.location.timezone, ...options }).format(parseWeatherTime(value));
const localClock = (value) => localDate(value,{hour:"2-digit",minute:"2-digit"});
const localClock = (value) => localDate(value,{hour:"2-digit",minute:"2-digit"});
function showError(message) { $("error").textContent = message; $("error").hidden = false; }
function clearError() { $("error").hidden = true; }
function closeSuggestions() { $("locationSuggestions").hidden = true; input.setAttribute("aria-expanded","false"); activeSuggestion=-1; }
function renderSuggestions(items) {
  suggestions=items; activeSuggestion=-1;
  const menu=$("locationSuggestions");
  if (!items.length) { closeSuggestions(); return; }
  menu.innerHTML=items.map((p,i)=>`<button class="suggestion-option" type="button" role="option" aria-selected="false" data-index="${i}"><span class="suggestion-pin">⌖</span><span class="suggestion-copy"><strong>${escapeHtml(p.name)}</strong><small>${escapeHtml([p.admin1,p.country].filter(Boolean).join(", "))}</small></span><span class="suggestion-arrow">↗</span></button>`).join("");
  menu.hidden=false; input.setAttribute("aria-expanded","true");
  menu.querySelectorAll("[data-index]").forEach(button=>button.addEventListener("click",()=>selectSuggestion(Number(button.dataset.index))));
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch])); }
async function searchLocations(query) {
  if (lookupController) lookupController.abort();
  lookupController=new AbortController();
  try {
    const response=await fetch("/api/locations?"+new URLSearchParams({q:query}),{signal:lookupController.signal});
    const data=await response.json();
    if (input.value.trim()===query) renderSuggestions(data.results||[]);
  } catch(error) { if(error.name!=="AbortError") closeSuggestions(); }
}
function selectSuggestion(index) {
  const place=suggestions[index]; if(!place)return;
  closeSuggestions(); input.value=place.name;
  requestWeather({latitude:String(place.latitude),longitude:String(place.longitude)},place);
}
async function requestWeather(params, selectedPlace=null) {
  clearError(); closeSuggestions(); searchButton.disabled=true; searchButton.innerHTML="Loading <span>…</span>";
  try {
    const response=await fetch("/api/weather?"+new URLSearchParams(params),{headers:{"accept":"application/json"}});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"Couldn't load weather. Try again.");
    if(selectedPlace) data.location={...data.location,...selectedPlace,name:selectedPlace.name};
    currentData=data; render();
  } catch(error) { showError(error.message||"Weather service is unavailable. Please try again."); }
  finally { searchButton.disabled=false; searchButton.innerHTML='Explore <span>↗</span>'; }
}
function loadWeather(city) { return requestWeather({city}); }
function aqiLabel(value) {
  if(value==null)return ["Unavailable","Air-quality data unavailable"];
  if(value<=50)return ["Good","Air quality is satisfactory"];
  if(value<=100)return ["Moderate","Acceptable for most people"];
  if(value<=150)return ["Sensitive groups","Some people may be affected"];
  if(value<=200)return ["Unhealthy","Limit prolonged outdoor exertion"];
  if(value<=300)return ["Very unhealthy","Consider reducing outdoor activity"];
  return ["Hazardous","Avoid prolonged outdoor exertion"];
}
function render() {
  const d=currentData,c=d.current,p=d.location,day=d.daily;
  $("emptyState").hidden=true; $("weatherContent").hidden=false;
  $("placeName").textContent=p.name;
  $("placeMeta").textContent=[p.admin1,p.country].filter(Boolean).join(", ")||p.timezone;
  $("weatherSymbol").textContent=symbols(c.weather_code,c.is_day);
  $("temperature").innerHTML=temp(c.temperature_2m)+'<span>'+degree()+'</span>';
  $("condition").textContent=c.description;
  $("feelsLike").textContent="Feels like "+temp(c.apparent_temperature)+degree();
  $("metricFeels").textContent=temp(c.apparent_temperature)+degree();
  $("humidity").textContent=c.relative_humidity_2m+"%";
  $("wind").textContent=Math.round(c.wind_speed_10m)+" km/h";
  $("windDirection").textContent=direction(c.wind_direction_10m)+" · "+Math.round(c.wind_direction_10m)+"°";
  $("pressure").textContent=Math.round(c.pressure_msl)+" hPa";
  $("clouds").textContent=c.cloud_cover+"%";
  $("precipitation").textContent=Number(c.precipitation).toFixed(1)+" mm";
  $("uvIndex").textContent=c.uv_index==null?"—":Number(c.uv_index).toFixed(1);
  $("uvNote").textContent=c.uv_index<3?"Low exposure":c.uv_index<6?"Moderate exposure":c.uv_index<8?"High exposure":c.uv_index<11?"Very high exposure":"Extreme exposure";
  $("windGusts").textContent=c.wind_gusts_10m==null?"—":Math.round(c.wind_gusts_10m)+" km/h";
  $("visibility").textContent=c.visibility==null?"—":(c.visibility/1000).toFixed(1)+" km";
  const aqi=d.airQuality, aqiValue=aqi?.us_aqi;
  $("airQuality").textContent=aqiValue==null?"—":Math.round(aqiValue);
  $("airQualityNote").textContent=aqiLabel(aqiValue)[0]+(aqi?.pm2_5!=null?" · PM2.5 "+aqi.pm2_5.toFixed(1):"");
  $("localTime").textContent="Local time · "+localClock(c.time);
  $("daylight").textContent=c.is_day?"☀ Daytime":"☾ Nighttime";
  $("updated").textContent="Local update · "+localClock(c.time);
  const weatherKind = c.weather_code===0 ? "clear" :
    [1,2,3].includes(c.weather_code) ? "cloudy" :
    [45,48].includes(c.weather_code) ? "fog" :
    [51,53,55,56,57,61,63,65,66,67,80,81,82].includes(c.weather_code) ? "rain" :
    [71,73,75,77,85,86].includes(c.weather_code) ? "snow" :
    [95,96,99].includes(c.weather_code) ? "storm" : "cloudy";
  const clockMinutes = Number(String(c.time).slice(11,13))*60 + Number(String(c.time).slice(14,16));
  const sunriseMinutes = Number(String(day.sunrise[0]).slice(11,13))*60 + Number(String(day.sunrise[0]).slice(14,16));
  const sunsetMinutes = Number(String(day.sunset[0]).slice(11,13))*60 + Number(String(day.sunset[0]).slice(14,16));
  const phase = clockMinutes < sunriseMinutes-45 ? "night" :
    clockMinutes < sunriseMinutes+75 ? "dawn" :
    clockMinutes > sunsetMinutes+45 ? "night" :
    clockMinutes > sunsetMinutes-75 ? "dusk" : (c.is_day ? "day" : "night");
  document.body.dataset.weather = weatherKind;
  document.body.dataset.phase = phase;
  $("coordinates").textContent=p.latitude.toFixed(2)+"°, "+p.longitude.toFixed(2)+"°";
  $("locationStatus").textContent="◎ Using location: "+[p.name,p.admin1,p.country].filter(Boolean).join(", ");
  $("sunrise").textContent=localClock(day.sunrise[0]);
  $("sunset").textContent=localClock(day.sunset[0]);
  $("uvMax").textContent=day.uv_index_max[0].toFixed(1);
  $("hourlyList").innerHTML=d.hourly.time.slice(0,24).filter((_,i)=>i%2===0).map((time,i)=>{
    const index=i*2,code=d.hourly.weather_code[index],rain=d.hourly.precipitation_probability[index]??0;
    return '<article class="hour-item"><div class="hour-time">'+(index===0?"Now":localDate(time,{hour:"numeric"}))+'</div><div class="hour-icon">'+symbols(code)+'</div><div class="hour-temp">'+temp(d.hourly.temperature_2m[index])+degree()+'</div><div class="hour-rain">💧 '+rain+'%</div></article>';
  }).join("");
  $("dailyList").innerHTML=day.time.map((date,i)=>'<div class="day-row"><div class="day-name">'+(i===0?"Today":localDate(date+"T12:00",{weekday:"short"}))+'</div><div><span class="day-symbol">'+symbols(day.weather_code[i])+'</span></div><div class="day-condition">'+(i===0?c.description:"Daily forecast")+'</div><div class="day-range"><span>'+temp(day.temperature_2m_max[i])+degree()+'</span><span>'+temp(day.temperature_2m_min[i])+degree()+'</span></div><div class="day-rain">'+(day.precipitation_probability_max[i]??0)+'% rain</div></div>').join("");
  $("unitToggle").innerHTML=fahrenheit?"°F <span>/</span> °C":"°C <span>/</span> °F";
}
input.addEventListener("input",()=>{
  clearTimeout(debounceTimer);
  const query=input.value.trim();
  if(query.length<2){closeSuggestions();return;}
  debounceTimer=setTimeout(()=>searchLocations(query),250);
});
input.addEventListener("keydown",event=>{
  if($("locationSuggestions").hidden)return;
  if(event.key==="ArrowDown"||event.key==="ArrowUp"){
    event.preventDefault();activeSuggestion=(activeSuggestion+(event.key==="ArrowDown"?1:-1)+suggestions.length)%suggestions.length;
    $("locationSuggestions").querySelectorAll(".suggestion-option").forEach((el,i)=>{el.setAttribute("aria-selected",String(i===activeSuggestion));});
    $("locationSuggestions").querySelectorAll(".suggestion-option")[activeSuggestion]?.scrollIntoView({block:"nearest"});
  } else if(event.key==="Enter"&&activeSuggestion>=0){event.preventDefault();selectSuggestion(activeSuggestion);}
  else if(event.key==="Escape")closeSuggestions();
});
document.addEventListener("click",event=>{if(!event.target.closest(".search-wrap"))closeSuggestions();});
form.addEventListener("submit",event=>{event.preventDefault();const query=input.value.trim();if(suggestions.length&& !$("locationSuggestions").hidden)selectSuggestion(activeSuggestion>=0?activeSuggestion:0);else if(query)loadWeather(query);else showError("Enter a city name to get started.");});
$("unitToggle").addEventListener("click",()=>{fahrenheit=!fahrenheit;if(currentData)render();else $("unitToggle").innerHTML=fahrenheit?"°F <span>/</span> °C":"°C <span>/</span> °F";});
$("locationButton").addEventListener("click",()=>{
  clearError();
  if(!navigator.geolocation){showError("Location access isn't supported by this browser.");return;}
  const button=$("locationButton");button.disabled=true;button.innerHTML="<span>◎</span> Finding your location…";
  navigator.geolocation.getCurrentPosition(pos=>{
    requestWeather({latitude:String(pos.coords.latitude),longitude:String(pos.coords.longitude)}).finally(()=>{
      button.disabled=false;button.innerHTML="<span>◎</span> Refresh my location";
    });
  },error=>{
    showError(error.code===1?"Location permission was denied. You can search for a city instead.":"Couldn't access your location. Try searching for a city.");
    button.disabled=false;button.innerHTML="<span>◎</span> Fetch my location";
  },{timeout:10000,maximumAge:300000});
});
document.querySelectorAll("[data-city]").forEach(button=>button.addEventListener("click",()=>loadWeather(button.dataset.city)));
