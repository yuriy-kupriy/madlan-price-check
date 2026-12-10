import { TileLayer } from 'react-leaflet';

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas';

/* shortcut: keyless Esri gray canvas; move to a keyed provider (MapTiler, language=he/en labels) before real traffic. */
export function BaseTiles() {
  return (
    <>
      <TileLayer
        attribution="Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors · Neighborhoods: Nominatim / OSM · Districts: CBS"
        maxNativeZoom={16}
        url={`${ESRI}/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`}
      />
      <TileLayer maxNativeZoom={16} url={`${ESRI}/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}`} />
    </>
  );
}
