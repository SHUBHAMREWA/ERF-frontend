'use client';
import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap, GeoJSON, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import toast from 'react-hot-toast';

// Fix for default marker icons in Leaflet + Next.js
const DefaultIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

// Custom styled markers for User (Pink) and ERF (Green)
const UserIcon = L.divIcon({
  html: `<div style="background-color: #ff007f; width: 36px; height: 36px; border-radius: 50% 50% 50% 0; transform: rotate(-45deg); display: flex; align-items: center; justify-content: center; border: 2px solid white; box-shadow: 0 0 15px rgba(255, 0, 127, 0.4);">
            <div style="transform: rotate(45deg); font-size: 18px;">👤</div>
         </div>`,
  className: 'custom-marker-user',
  iconSize: [36, 36],
  iconAnchor: [18, 36],
  popupAnchor: [0, -36]
});

const ERFIcon = L.divIcon({
  html: `<div style="background-color: #22c55e; width: 36px; height: 36px; border-radius: 50% 50% 50% 0; transform: rotate(-45deg); display: flex; align-items: center; justify-content: center; border: 2px solid white; box-shadow: 0 0 15px rgba(34, 197, 94, 0.4);">
            <div style="transform: rotate(45deg); font-size: 18px;">🦺</div>
         </div>`,
  className: 'custom-marker-erf',
  iconSize: [36, 36],
  iconAnchor: [18, 36],
  popupAnchor: [0, -36]
});

function ChangeView({ center }) {
  const map = useMap();
  useEffect(() => {
    if (center && center[0] && center[1]) {
      map.setView(center);
    }
    // Force Leaflet to recalculate its container size after mount/update
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 100);
    return () => clearTimeout(timer);
  }, [center, map]);
  return null;
}

// "My Location" Control Component
function MyLocationControl() {
  const map = useMap();
  const [locating, setLocating] = useState(false);

  const handleMyLocation = () => {
    setLocating(true);
    if (!navigator.geolocation) {
      toast.error('Geolocation not supported');
      setLocating(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        map.flyTo([latitude, longitude], 16, { duration: 1.5 });
        setLocating(false);
      },
      (err) => {
        toast.error('Could not get your location');
        setLocating(false);
      },
      { enableHighAccuracy: true }
    );
  };

  return (
    <div className="leaflet-top leaflet-right" style={{ marginTop: '10px', marginRight: '10px' }}>
      <div className="leaflet-control leaflet-bar">
        <button
          onClick={handleMyLocation}
          title="My Location"
          style={{
            backgroundColor: 'white',
            width: '44px',
            height: '44px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            border: 'none',
            borderRadius: '12px',
            boxShadow: '0 4px 15px rgba(0,0,0,0.15)',
            fontSize: '20px',
            transition: 'all 0.3s ease',
            color: '#ff007f'
          }}
          className="hover:scale-110 active:scale-95"
        >
          {locating ? <span className="animate-spin text-xs">🌀</span> : '📍'}
        </button>
      </div>
    </div>
  );
}

function LocationMarker() {
  const [position, setPosition] = useState(null);
  useMapEvents({
    click(e) {
      setPosition(e.latlng);
    },
  });

  return position === null ? null : (
    <Marker position={position} icon={DefaultIcon}>
      <Popup>
        <div className="text-xs font-bold space-y-2">
          <p className="text-primary uppercase tracking-widest text-[8px]">Pinned Location</p>
          <a 
            href={`https://www.google.com/maps/dir/?api=1&destination=${position.lat},${position.lng}`}
            target="_blank" rel="noopener noreferrer"
            className="block text-center py-2 px-3 bg-primary text-white rounded-lg text-[10px] uppercase tracking-widest font-black shadow-lg"
          >
            Navigate Here 🗺️
          </a>
        </div>
      </Popup>
    </Marker>
  );
}

export default function LeafletMap({ 
  center = [22.5937, 78.9629], 
  zoom = 5, 
  markers = [], 
  erfMarkers = [],
  className = "h-full w-full"
}) {
  const [mounted, setMounted] = useState(false);
  const [geoJsonData, setGeoJsonData] = useState(null);

  useEffect(() => {
    setMounted(true);
    // Fetch official India boundary (Survey of India compliant GeoJSON)
    fetch('https://raw.githubusercontent.com/datameet/maps/master/Country/india-soi.geojson')
      .then(res => res.json())
      .then(data => setGeoJsonData(data))
      .catch(err => console.error("Boundary load failed", err));
  }, []);

  if (!mounted) return <div className={className + " bg-secondary animate-pulse"} />;

  return (
    <div className={className} style={{ position: 'relative', height: '100%', width: '100%' }}>
      <MapContainer 
        center={center} 
        zoom={zoom} 
        style={{ height: '100%', width: '100%' }}
        zoomControl={true}
      >
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
          attribution='&copy; CARTO'
        />
        
        {/* Official India Boundary Overlay */}
        {geoJsonData && (
          <GeoJSON 
            data={geoJsonData} 
            style={{
              color: '#3b82f6', // Primary Blue
              weight: 2,
              opacity: 0.8,
              fillOpacity: 0
            }} 
          />
        )}
        
        <ChangeView center={center} />
        <MyLocationControl />
        <LocationMarker />
        
        {/* Primary Markers (e.g. Rescue Location) */}
      {markers.map((m, idx) => (
        <Marker key={idx} position={[m.lat, m.lng]} icon={UserIcon}>
          <Popup>
            <div className="text-xs font-bold space-y-2">
              <p>{m.label || 'Rescue Spot'}</p>
              <a 
                href={`https://www.google.com/maps/dir/?api=1&destination=${m.lat},${m.lng}`}
                target="_blank" rel="noopener noreferrer"
                className="block text-center py-1.5 px-3 bg-primary text-white rounded-lg text-[10px] uppercase tracking-widest font-black shadow-lg shadow-primary/20"
              >
                Navigate 🗺️
              </a>
            </div>
          </Popup>
        </Marker>
      ))}

      {/* ERF Responders */}
      {erfMarkers.map((m) => (
        <Marker key={m._id} position={[m.lat, m.lng]} icon={ERFIcon}>
          <Popup>
            <div className="text-xs font-bold space-y-2">
              <p>{m.name}</p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-widest">{m.type}</p>
              <a 
                href={`https://www.google.com/maps/dir/?api=1&destination=${m.lat},${m.lng}`}
                target="_blank" rel="noopener noreferrer"
                className="block text-center py-1.5 px-3 bg-secondary text-foreground border border-border rounded-lg text-[10px] uppercase tracking-widest font-black"
              >
                Track To Him 🗺️
              </a>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
    </div>
  );
}
