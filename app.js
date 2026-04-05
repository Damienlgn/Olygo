// --- CONFIGURATION ---
const FRANCE_CENTER = [46.603354, 1.888334];
const MAX_DAYS = 30; 
let allStations = [];

// Détection automatique de l'adresse du serveur pour que ça marche sur mobile
const API_URL = "/api/fuel";

// --- INITIALISATION CARTE & COUCHES ---

const classique = L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
    attribution: '© OpenStreetMap'
});

const satellite = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    attribution: 'Tiles © Esri'
});

const map = L.map('map', { 
    zoomControl: false,
    layers: [classique] 
}).setView(FRANCE_CENTER, 6);

const markers = L.markerClusterGroup({ 
    disableClusteringAtZoom: 14,
    showCoverageOnHover: false 
});

// --- INTERFACE (BOUTONS) ---
const controls = document.createElement('div');
controls.className = 'custom-controls';
controls.innerHTML = `
    <button class="map-btn" onclick="map.zoomIn()" title="Zoom +"><i class="fa-solid fa-plus"></i></button>
    <button class="map-btn" onclick="map.zoomOut()" title="Zoom -"><i class="fa-solid fa-minus"></i></button>
    <button class="map-btn" onclick="locateUser()" title="Me localiser"><i class="fa-solid fa-location-crosshairs"></i></button>
    <button class="map-btn" onclick="map.flyTo([46.6, 2.2], 6)" title="Vue France"><i class="fa-solid fa-house"></i></button>
`;
document.getElementById('map').appendChild(controls);

// --- SÉLECTEUR DE MODE (SATELLITE/PLAN) ---
const baseMaps = {
    "Plan": classique,
    "Sat": satellite
};

const layerControl = L.control.layers(baseMaps, null, { 
    position: 'topright'
});
layerControl.addTo(map);

const layerElement = layerControl.getContainer();
layerElement.classList.add('custom-layer-control');
document.querySelector('.custom-controls').appendChild(layerElement);

function locateUser() {
    map.locate({setView: true, maxZoom: 14});
}

map.on('locationfound', (e) => {
    L.marker(e.latlng).addTo(map).bindPopup("Vous êtes ici").openPopup();
});

// --- UTILITAIRES DE DONNÉES ---

function isPriceFresh(dateStr) {
    if (!dateStr) return false;
    const updateDate = new Date(dateStr);
    const today = new Date();
    const diffTime = Math.abs(today - updateDate);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays <= MAX_DAYS;
}

function getCleanFreshPrices(station) {
    if (!station || !station.prix) return [];
    let rawPrices = Array.isArray(station.prix) ? station.prix : [station.prix];
    return rawPrices.filter(p => p && isPriceFresh(p["@maj"]));
}

// --- LOGIQUE DE RECHERCHE ---

function prepareSuggestions() {
    const datalist = document.getElementById('station-suggestions');
    if (!datalist) return;
    const suggestions = new Set();
    allStations.forEach(s => {
        if (s.ville) suggestions.add(`${s.cp || ''} ${s.ville.toUpperCase()}`.trim());
    });
    datalist.innerHTML = Array.from(suggestions).sort().map(text => `<option value="${text}">`).join('');
}

function handleSearch(event) {
    if (event.key === "Enter") executeSearch();
}

function executeSearch() {
    let input = document.getElementById('search-input');
    let query = input.value.toLowerCase().trim();
    if (!query) return;

    if (query.includes(" ")) {
        const parts = query.split(" ");
        if (!isNaN(parts[0])) query = parts[0];
    }

    const result = allStations.find(s => {
        const v = (s.ville || "").toLowerCase();
        const a = (s.adresse || "").toLowerCase();
        const cp = (s.cp || "").toString();
        return v.includes(query) || a.includes(query) || cp.includes(query);
    });

    if (result) {
        map.flyTo([result.lat, result.lon], 15);
        setTimeout(() => {
            markers.eachLayer(layer => {
                if (layer.getLatLng().lat === result.lat && layer.getLatLng().lng === result.lon) {
                    layer.openPopup();
                }
            });
        }, 1200);
    }
}

// --- SIDEBARS ---

function updateNationalRecords(data) {
    const fuels = ["Gazole", "SP95", "E10", "SP98", "E85", "GPLc"];
    const container = document.getElementById('national-records');
    if (!container) return;
    container.innerHTML = "";

    fuels.forEach(fuel => {
        let best = null;
        data.forEach(s => {
            const prices = getCleanFreshPrices(s);
            const p = prices.find(item => item["@nom"] === fuel);
            if (p && p["@valeur"]) {
                const val = parseFloat(p["@valeur"]);
                if (!best || val < parseFloat(best.p["@valeur"])) best = { s, p };
            }
        });

        if (best) {
            container.innerHTML += `
                <div class="record-card" onclick="map.flyTo([${best.s.lat}, ${best.s.lon}], 15)">
                    <span class="fuel-type">${fuel}</span>
                    <span class="fuel-price">${parseFloat(best.p["@valeur"]).toFixed(3)}€</span>
                    <div class="fuel-city">
                        <span class="truncate-text" title="${best.s.adresse}">${best.s.adresse}</span>
                        <span class="truncate-text" style="font-size:0.65rem; opacity:0.7;">${best.s.ville}</span>
                    </div>
                </div>`;
        }
    });
}

function updateLocalBest() {
    const bounds = map.getBounds();
    const container = document.getElementById('local-best');
    if (!container) return;
    
    const visible = allStations.filter(s => s.lat && s.lon && bounds.contains([s.lat, s.lon]));
    container.innerHTML = "";
    const allFuels = ["Gazole", "SP95", "E10", "SP98", "E85", "GPLc"];

    allFuels.forEach(fuel => {
        let best = null;
        visible.forEach(s => {
            const prices = getCleanFreshPrices(s);
            const p = prices.find(item => item["@nom"] === fuel);
            if (p && p["@valeur"]) {
                const val = parseFloat(p["@valeur"]);
                if (!best || val < parseFloat(best.p["@valeur"])) best = { s, p };
            }
        });

        if (best) {
            container.innerHTML += `
                <div class="local-item" onclick="map.flyTo([${best.s.lat}, ${best.s.lon}], 16)">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
                        <div>
                            <div class="fuel-type">${fuel}</div>
                            <div style="color:var(--primary); font-weight:bold;">${parseFloat(best.p["@valeur"]).toFixed(3)}€</div>
                        </div>
                        <div style="text-align:right; min-width:0;">
                            <div class="truncate-text" style="font-size:0.8rem; font-weight:700;">${best.s.adresse}</div>
                            <div style="font-size:0.7rem; color:gray;">${best.s.ville}</div>
                        </div>
                    </div>
                </div>`;
        }
    });
}

map.on('moveend', updateLocalBest);

// --- INITIALISATION ---
async function init() {
    const statusEl = document.getElementById('status');
    try {
        const res = await fetch(API_URL);
        
        // --- AJOUTE CETTE VÉRIFICATION ---
        if (!res.ok) {
            throw new Error(`Erreur HTTP: ${res.status}`);
        }
        
        const contentType = res.headers.get("content-type");
        if (!contentType || !contentType.includes("application/json")) {
            throw new Error("Le serveur n'a pas renvoyé de JSON !");
        }
        // ---------------------------------

        const rawData = await res.json();
        
        allStations = rawData.filter(s => s && getCleanFreshPrices(s).length > 0);
        if (statusEl) statusEl.innerText = `${allStations.length.toLocaleString()} STATIONS`;
        
        updateNationalRecords(allStations);
        updateLocalBest();
        prepareSuggestions();

        allStations.forEach(s => {
            const prices = getCleanFreshPrices(s);
            let phtml = "";
            prices.sort((a, b) => (a["@nom"] || "").localeCompare(b["@nom"] || ""));
            
            prices.forEach(p => {
                const dateStr = p["@maj"] ? new Date(p["@maj"]).toLocaleDateString('fr-FR', {day:'numeric', month:'short'}) : "?";
                phtml += `
                    <div style="display:flex; justify-content:space-between; margin: 4px 0; border-bottom: 1px dotted #ccc;">
                        <span style="font-size:0.85rem">${p["@nom"]} <small style="color:gray; font-size:10px;">(${dateStr})</small></span> 
                        <b style="color:#059669">${p["@valeur"]}€</b>
                    </div>`;
            });

            // Bouton de navigation
            const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}`;

            const m = L.circleMarker([s.lat, s.lon], { 
                radius: 7, fillColor: "#3b82f6", color: "#fff", weight: 2, fillOpacity: 0.9 
            });

            m.bindPopup(`
                <div class="popup-container">
                    <div style="color:var(--primary); font-weight:800; font-size:14px; margin-bottom:5px;">${s.adresse}</div>
                    <small style="color:gray; text-transform: uppercase;">${s.cp || ''} ${s.ville}</small>
                    <hr style="margin:8px 0; border:0; border-top:1px solid #eee;">
                    ${phtml}
                    <a href="${googleMapsUrl}" target="_blank" class="btn-navigate">
                        <i class="fa-solid fa-location-arrow"></i> S'y rendre
                    </a>
                </div>
            `);
            markers.addLayer(m);
        });
        map.addLayer(markers);
    } catch (e) { 
        if (statusEl) statusEl.innerText = "ERREUR SERVEUR";
        console.error(e);
    }
}

// Gestion Sidebar Mobile
const sidebar = document.querySelector('.sidebar');
sidebar.addEventListener('click', (e) => {
    // On n'ouvre la sidebar que si on clique sur la barre elle-même, pas sur un record
    if (window.innerWidth <= 768 && !e.target.closest('.record-card') && !e.target.closest('.local-item')) {
        sidebar.classList.toggle('open');
    }
});

map.on('click', () => {
    if (window.innerWidth <= 768) sidebar.classList.remove('open');
});

init();