import React, { useRef, useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker } from 'react-leaflet';
import { useSelector } from 'react-redux';
import { useAppDispatch } from 'store/hooks';
import L from 'leaflet';
import type { WithStyles } from '@mui/styles';
import withStyles from '@mui/styles/withStyles';
import createStyles from '@mui/styles/createStyles';

import type { Site } from 'store/Sites/types';

import {
  setDiveLocation,
  diveLocationSelector,
} from 'store/Survey/surveySlice';
import marker from '../../../assets/marker.png';

const pinIcon = L.icon({
  iconUrl: marker,
  iconSize: [20, 30],
  iconAnchor: [10, 30],
  popupAnchor: [0, -41],
});

function SiteMap({ polygon, classes }: SiteMapProps) {
  const mapRef = useRef<L.Map>(null);
  const diveLocation = useSelector(diveLocationSelector);
  const [markerLat, setMarkerLat] = useState<number | null>(null);
  const [markerLng, setMarkerLng] = useState<number | null>(null);
  const dispatch = useAppDispatch();

  useEffect(() => {
    const { current } = mapRef;
    if (current) {
      const map = current;
      // Initialize map's position to fit the given polygon
      if (polygon.type === 'Polygon') {
        map.fitBounds(L.polygon(polygon.coordinates).getBounds());
      } else {
        map.panTo(new L.LatLng(polygon.coordinates[1], polygon.coordinates[0]));
      }
      const zoom = map.getZoom();
      if (zoom < Infinity) {
        // User can't zoom out from the initial frame
        map.setMinZoom(zoom);
      } else {
        map.setZoom(8);
        map.setMinZoom(8);
      }
    }
  }, [mapRef, polygon]);

  useEffect(() => {
    const { current } = mapRef;
    if (current) {
      const map = current;
      map.on('click', (event: any) => {
        setMarkerLat(event.latlng.lat);
        setMarkerLng(event.latlng.lng);
        dispatch(
          setDiveLocation({
            lat: event.latlng.lat,
            lng: event.latlng.lng,
          }),
        );
      });
    }
  }, [dispatch]);

  useEffect(() => {
    if (polygon.type === 'Point' && !diveLocation) {
      setMarkerLat(polygon.coordinates[1]);
      setMarkerLng(polygon.coordinates[0]);
      dispatch(
        setDiveLocation({
          lat: polygon.coordinates[1],
          lng: polygon.coordinates[0],
        }),
      );
    }
  }, [polygon, diveLocation, dispatch]);

  useEffect(() => {
    if (diveLocation) {
      setMarkerLat(diveLocation.lat);
      setMarkerLng(diveLocation.lng);
    }
  }, [diveLocation]);

  return (
    <MapContainer
      ref={mapRef}
      className={classes.map}
      center={
        polygon.type === 'Polygon'
          ? [0, 0]
          : [polygon.coordinates[1], polygon.coordinates[0]]
      }
      zoom={13}
      style={{ height: '400px', width: '100%' }}
    >
      <TileLayer url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}" />
      {markerLat && markerLng && (
        <Marker icon={pinIcon} position={[markerLat, markerLng]} />
      )}
    </MapContainer>
  );
}

const styles = () =>
  createStyles({
    map: {
      height: '100%',
      width: '100%',
      borderRadius: 4,
    },
  });

interface SiteMapIncomingProps {
  polygon: Site['polygon'];
}

type SiteMapProps = WithStyles<typeof styles> & SiteMapIncomingProps;

export default withStyles(styles)(SiteMap);
