const express = require('express');
const axios = require('axios');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = 3000;

// 1. Middlewares de base
app.use(cors());
// Sert les fichiers statiques (CSS, JS, Images)
app.use(express.static(path.join(__dirname))); 

const API_URL = "https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/prix-des-carburants-en-france-flux-instantane-v2/exports/json";

let cachedData = null;
let lastFetch = 0;

// 2. Route API (Prioritaire)
app.get('/api/fuel', async (req, res) => {
    const now = Date.now();
    if (cachedData && (now - lastFetch < 600000)) {
        return res.json(cachedData);
    }

    try {
        console.log("🔄 Récupération des données API...");
        const response = await axios.get(API_URL);
        const results = Array.isArray(response.data) ? response.data : (response.data.results || []);

        const data = results.map(s => ({
            id: s.id,
            adresse: s.adresse,
            ville: s.ville,
            cp: s.cp,
            lat: s.geom ? s.geom.lat : null,
            lon: s.geom ? s.geom.lon : null,
            prix: typeof s.prix === 'string' ? JSON.parse(s.prix) : (s.prix || [])
        })).filter(s => s.lat && s.lon);
        
        cachedData = data;
        lastFetch = now;
        res.json(data);
    } catch (err) {
        console.error("❌ Erreur Fetch API:", err.message);
        res.status(500).json({ error: "Erreur serveur" });
    }
});

// 3. SOLUTION DE SECOURS (Si aucune route n'a matché au-dessus)
// Au lieu d'une route avec '*', on utilise un middleware final
app.use((req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Écoute sur 0.0.0.0 (Important pour le mobile)
app.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ Serveur CarbuMap démarré !`);
    console.log(`🏠 Local: http://localhost:${PORT}`);
    console.log(`📱 Mobile: http://TON_IP_LOCALE:${PORT}`);
});