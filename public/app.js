const $ = (id) => document.getElementById(id);
const form = $("searchForm"), input = $("cityInput"), searchButton = $("searchButton");
let currentData = null, fahrenheit = false;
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
const localDate = (value, options) => new Intl.DateTimeFormat(undefined, { timeZone: currentData.location.timezone, ...options }).format(new Date(value));
function showError(message) { $("error").textContent = message; $("error").hidden = false; }
function clearError() { $("error").hidden = true; }
async function loadWeather(city) {
  clearError(); searchButton.disabled = true; searchButton.innerHTML = "Loading <span>…</span>";
  try {
    const response = await fetch("/api/weather?" + new URLSearchParams({city}), {headers:{"accept":"application/json"}});
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Couldn't load weather. Try again.");
    currentData = data; input.value = city; render();
  } catch (error) { showError(error.message || "Weather service is unavailable. Please try again."); }
  finally { searchButton.disabled = false; searchButton.innerHTML = 'Explore <span>↗</span>'; }
}
function render() {
  const d = currentData, c = d.current, place = d.location;
  $("emptyState").hidden = true; $("weatherContent").hidden = false;
  $("placeName").textContent = place.name;
  $("placeMeta").textContent = [place.admin1, place.country].filter(Boolean).join(", ");
  $("weatherSymbol").textContent = symbols(c.weather_code, c.is_day);
  $("temperature").innerHTML = temp(c.temperature_2m) + '<span>' + degree() + '</span>';
  $("condition").textContent = c.description;
  $("feelsLike").textContent = "Feels like " + temp(c.apparent_temperature) + degree();
  $("metricFeels").textContent = temp(c.apparent_temperature) + degree();
  $("humidity").textContent = c.relative_humidity_2m + "%";
  $("wind").textContent = Math.round(c.wind_speed_10m) + " km/h";
  $("windDirection").textContent = direction(c.wind_direction_10m) + " · " + Math.round(c.wind_direction_10m) + "°";
  $("pressure").textContent = Math.round(c.pressure_msl) + " hPa";
  $("clouds").textContent = c.cloud_cover + "%";
  $("precipitation").textContent = Number(c.precipitation).toFixed(1) + " mm";
  $("localTime").textContent = "Local time · " + localDate(c.time, {hour:"2-digit",minute:"2-digit"});
  $("daylight").textContent = c.is_day ? "☀ Daytime" : "☾ Nighttime";
  $("updated").textContent = "Updated " + new Intl.DateTimeFormat(undefined,{hour:"2-digit",minute:"2-digit"}).format(new Date());
  $("coordinates").textContent = place.latitude.toFixed(2) + "°, " + place.longitude.toFixed(2) + "°";
  $("hourlyList").innerHTML = d.hourly.time.slice(0,24).filter((_,i)=>i%2===0).map((time,i)=>{
    const index=i*2, code=d.hourly.weather_code[index], rain=d.hourly.precipitation_probability[index] ?? 0;
    return '<article class="hour-item"><div class="hour-time">'+(index===0?"Now":localDate(time,{hour:"numeric"}))+'</div><div class="hour-icon">'+symbols(code)+'</div><div class="hour-temp">'+temp(d.hourly.temperature_2m[index])+degree()+'</div><div class="hour-rain">💧 '+rain+'%</div></article>';
  }).join("");
  $("dailyList").innerHTML = d.daily.time.map((date,i)=>'<div class="day-row"><div class="day-name">'+(i===0?"Today":localDate(date+"T12:00",{weekday:"short"}))+'</div><div><span class="day-symbol">'+symbols(d.daily.weather_code[i])+'</span></div><div class="day-condition">'+(i===0?c.description:"Daily forecast")+'</div><div class="day-range"><span>'+temp(d.daily.temperature_2m_max[i])+degree()+'</span><span>'+temp(d.daily.temperature_2m_min[i])+degree()+'</span></div><div class="day-rain">'+(d.daily.precipitation_probability_max[i]??0)+'% rain</div></div>').join("");
  $("unitToggle").innerHTML = fahrenheit ? "°F <span>/</span> °C" : "°C <span>/</span> °F";
}
form.addEventListener("submit",e=>{e.preventDefault();const city=input.value.trim();if(city)loadWeather(city);else showError("Enter a city name to get started.");});
$("unitToggle").addEventListener("click",()=>{fahrenheit=!fahrenheit;if(currentData)render();else $("unitToggle").innerHTML=fahrenheit?"°F <span>/</span> °C":"°C <span>/</span> °F";});
$("locationButton").addEventListener("click",()=>{
  clearError();
  if(!navigator.geolocation){showError("Location access isn't supported by this browser.");return;}
  $("locationButton").disabled=true;$("locationButton").textContent="Locating…";
  navigator.geolocation.getCurrentPosition(async pos=>{
    try{
      const u=new URL("https://geocoding-api.open-meteo.com/v1/reverse");
      u.searchParams.set("latitude",pos.coords.latitude);u.searchParams.set("longitude",pos.coords.longitude);u.searchParams.set("language","en");u.searchParams.set("format","json");
      const r=await fetch(u);const j=await r.json();const place=j.results?.[0];
      if(!place)throw new Error("Couldn't determine your city. Search by name instead.");
      await loadWeather(place.name);
    }catch(err){showError(err.message);}
    finally{$("locationButton").disabled=false;$("locationButton").innerHTML="<span>◎</span> Use my location";}
  },err=>{showError(err.code===1?"Location permission was denied. You can search for a city instead.":"Couldn't access your location. Try searching for a city.");$("locationButton").disabled=false;$("locationButton").innerHTML="<span>◎</span> Use my location";},{timeout:10000,maximumAge:300000});
});
document.querySelectorAll("[data-city]").forEach(button=>button.addEventListener("click",()=>loadWeather(button.dataset.city)));
