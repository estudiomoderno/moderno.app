import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import model from '../app/places.js';
const source=fs.readFileSync(new URL('../app/places.js',import.meta.url),'utf8');
const key='AIza'+'x'.repeat(35);
function fixture(config){let sdk=0,calls=[],tokens=0;const api={AutocompleteSessionToken:class{constructor(){this.id=++tokens;}},AutocompleteSuggestion:{fetchAutocompleteSuggestions:async q=>{calls.push(q);return {suggestions:[]};}}};const c={fetch:async()=>({ok:true,json:async()=>config}),AbortSignal,URL,URLSearchParams,setTimeout,clearTimeout,document:{createElement(){sdk++;throw Error('unexpected SDK');}},google:{maps:{importLibrary:async()=>api}}};vm.createContext(c);vm.runInContext(source,c);return {c,api,calls,sdk:()=>sdk};}
test('address parsing handles street number, province and city fallbacks',()=>{const component=(type,longText)=>({types:[type],longText});assert.deepEqual(model.address({id:'fixture-place',addressComponents:[component('route','Calle ficticia'),component('street_number','12B'),component('postal_town','Ciudad'),component('administrative_area_level_2','Provincia'),component('postal_code','00123'),component('country','España')]}),{street:'Calle ficticia',number:'12B',city:'Ciudad',province:'Provincia',cp:'00123',country:'España',placeId:'fixture-place'});assert.equal(model.address({}).placeId,'');});
test('selecting an urbanization without a route uses its name and fills only details provided by Google',async()=>{
 const f=fixture({browserKey:key,locationPersistenceReady:false});
 const title='Urbanización Colinas de Prueba';
 const label=`${title}, Villa de Prueba, España`;
 const prediction={placeId:'fixture-neighborhood',mainText:{text:title},text:{toString:()=>label},
  toPlace:()=>({fetchFields:async()=>{},addressComponents:[
   {types:['sublocality','sublocality_level_1'],longText:'Barrio de Prueba'},
   {types:['locality'],longText:'Villa de Prueba'},
   {types:['administrative_area_level_2'],longText:'Provincia de Prueba'},
   {types:['country'],longText:'España'},
  ]})};
 f.api.AutocompleteSuggestion.fetchAutocompleteSuggestions=async()=>({suggestions:[{placePrediction:prediction}]});
 const session=await f.c.ModernoPlaces.session();
 const [option]=await session.search('urbanización colinas');
 assert.equal(option.label,label);
 assert.deepEqual({...await session.select(option)},{street:title,number:'',city:'Villa de Prueba',province:'Provincia de Prueba',cp:'',country:'España',placeId:'fixture-neighborhood'});
});
test('a structured street takes precedence and a locality alone does not become a street',()=>{
 const locality={types:['locality'],longText:'Villa de Prueba'};
 const prediction={mainText:{text:'Villa de Prueba'}};
 assert.equal(model.address({addressComponents:[locality,{types:['route'],longText:'Calle ficticia'}]},prediction).street,'Calle ficticia');
 assert.equal(model.address({addressComponents:[locality,{types:['neighborhood'],longText:'Barrio de Prueba'}]}).street,'Barrio de Prueba');
 assert.equal(model.address({addressComponents:[locality]},prediction).street,'');
});
test('missing key never activates Google; configured search is independent of persistence',async()=>{const disabled=fixture({browserKey:'',locationPersistenceReady:false});assert.equal(await disabled.c.ModernoPlaces.available(),false);await assert.rejects(disabled.c.ModernoPlaces.session());assert.equal(disabled.sdk(),0);assert.equal(disabled.c.ModernoPlaces.enabled(),false);const search=fixture({browserKey:key,locationPersistenceReady:false});assert.equal(await search.c.ModernoPlaces.available(),true);await search.c.ModernoPlaces.session();assert.equal(search.c.ModernoPlaces.enabled(),true);assert.equal(search.c.ModernoPlaces.canPersistLocation(),false);});
test('session tokens rotate on selection and closed/stale suggestions are discarded',async()=>{const f=fixture({browserKey:key,locationPersistenceReady:true}),session=await f.c.ModernoPlaces.session();assert.equal(f.c.ModernoPlaces.enabled(),true);assert.equal(f.c.ModernoPlaces.canPersistLocation(),true);await session.search('Calle ficticia');const token=f.calls[0].sessionToken;let fields;await session.select({prediction:{toPlace:()=>({id:'fixture-place',addressComponents:[],fetchFields:async v=>{fields=v.fields;}})}});assert.deepEqual(Array.from(fields),['id','addressComponents']);await session.search('Otro domicilio');assert.notEqual(f.calls[1].sessionToken,token);let resolve;f.api.AutocompleteSuggestion.fetchAutocompleteSuggestions=()=>new Promise(r=>resolve=r);const pending=session.search('Consulta antigua');session.invalidate();resolve({suggestions:[{placePrediction:{text:{toString:()=> 'stale'}}}]});assert.equal((await pending).length,0);session.close();assert.equal((await session.search('No requests')).length,0);});
test('draft edits clear the selected location and do not persist coordinates',()=>{const controller=fs.readFileSync(new URL('../app/new-project.js',import.meta.url),'utf8');assert.match(controller,/includes\(key\)\)draft.placeId=''/);const html=fs.readFileSync(new URL('../app/index.html',import.meta.url),'utf8');assert.match(html,/draft.placeId&&window.ModernoPlaces\?\.canPersistLocation\?\.\(\)/);assert.doesNotMatch(source,/localStorage|sessionStorage/);});

import {settings} from './build-places-config.mjs';
test('deployment requires an explicit persistence gate and never accepts another service secret',()=>{assert.deepEqual(settings({}),{browserKey:'',locationPersistenceReady:false});assert.equal(settings({GOOGLE_MAPS_BROWSER_KEY:key,PLACES_LOCATION_READY:'false'}).locationPersistenceReady,false);assert.equal(settings({GOOGLE_MAPS_BROWSER_KEY:key,PLACES_LOCATION_READY:'true'}).locationPersistenceReady,true);assert.throws(()=>settings({GOOGLE_MAPS_BROWSER_KEY:'private-server-key'}),/Formato inesperado/);});

test('map lookup requests only transient coordinates and rejects unavailable or invalid points',async()=>{const f=fixture({browserKey:key,locationPersistenceReady:false});let request;f.api.Place={searchByText:async q=>{request=q;return {places:[{location:{lat:()=>40.4,lng:()=>-3.7}}]};}};const point=await f.c.ModernoPlaces.locate('Calle ficticia');assert.equal(point.lat,40.4);assert.equal(point.lng,-3.7);assert.deepEqual(Array.from(request.fields),['id','location']);assert.equal(request.maxResultCount,1);assert.equal(f.c.ModernoPlaces.canPersistLocation(),false);f.api.Place.searchByText=async()=>({places:[]});assert.equal(await f.c.ModernoPlaces.locate('Sin resultados'),null);f.api.Place.searchByText=async()=>({places:[{location:{lat:()=>NaN,lng:()=>-3}}]});assert.equal(await f.c.ModernoPlaces.locate('Inválida'),null);});
