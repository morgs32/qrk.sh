"use client";

import type { Map as MapboxMap, Marker } from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { useEffect, useRef, useState } from "react";
import { makeComponentView } from "../../react/makeComponentView";
import { mapCanvasComponentMetadata } from "../definition/generator/MapCanvasComponentMetadata";

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || process.env.PUBLIC_MAPBOX_TOKEN;

export const mapCanvasView = makeComponentView(mapCanvasComponentMetadata, {
  component(props) {
    const { longitude, latitude, googlePlaceId, name } = props;
    const mapContainerRef = useRef<HTMLDivElement>(null);
    const [visible, setVisible] = useState(false);
    const [mapReady, setMapReady] = useState(false);

    useEffect(() => {
      const container = mapContainerRef.current;
      if (container === null) return;
      const update = () => setVisible(container.getClientRects().length > 0);
      const observer = new ResizeObserver(update);
      observer.observe(container);
      update();
      return () => observer.disconnect();
    }, []);

    useEffect(() => {
      const container = mapContainerRef.current;
      if (container === null || !visible) {
        return;
      }

      let disposed = false;
      let map: MapboxMap | undefined;
      let marker: Marker | undefined;
      const resizeObserver = new ResizeObserver(() => map?.resize());
      const observer = new IntersectionObserver(
        async (entries) => {
          if (disposed || container.getClientRects().length === 0) return;
          if (!entries.some((entry) => entry.isIntersecting)) return;
          observer.disconnect();
          try {
            const { default: mapboxgl } = await import("mapbox-gl");
            if (disposed || container.getClientRects().length === 0) return;
            if (!MAPBOX_TOKEN) {
              throw new Error("A public Mapbox token is required to render Map bricks");
            }

            mapboxgl.accessToken = MAPBOX_TOKEN;
            map = new mapboxgl.Map({
              container,
              style: "mapbox://styles/mapbox/streets-v12",
              center: [longitude, latitude],
              zoom: 14,
              attributionControl: false,
            });
            // Mapbox can emit load even if every streets tile failed.
            let mapLoaded = false;
            let streetsTileLoaded = false;
            map.on("sourcedata", ({ source, tile }) => {
              if (streetsTileLoaded || source?.type !== "vector" || tile?.state !== "loaded")
                return;
              streetsTileLoaded = true;
              if (mapLoaded) setMapReady(true);
            });
            map.once("load", () => {
              mapLoaded = true;
              if (streetsTileLoaded) setMapReady(true);
            });
            map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-right");
            map.addControl(new mapboxgl.AttributionControl({ compact: true }), "bottom-right");
            marker = new mapboxgl.Marker().setLngLat([longitude, latitude]).addTo(map);
            marker.getElement().dataset.mapMarkerPlaceId = googlePlaceId;
            resizeObserver.observe(container);
          } catch (error) {
            if (!disposed) console.error("Unable to load the Map Brick", error);
          }
        },
        { rootMargin: "200px 0px" },
      );
      observer.observe(container);

      return () => {
        disposed = true;
        observer.disconnect();
        resizeObserver.disconnect();
        marker?.remove();
        map?.remove();
        setMapReady(false);
      };
    }, [googlePlaceId, latitude, longitude, visible]);

    return (
      <div
        className="relative min-h-[200px] w-full overflow-hidden bg-muted"
        onClick={(event) => event.stopPropagation()}
      >
        <div
          aria-label={`Map of ${name}`}
          className="absolute! inset-0 inert:invisible"
          data-map-place-id={googlePlaceId}
          inert={!mapReady}
          ref={mapContainerRef}
        />
        {!mapReady && (
          <div className="absolute inset-0 grid place-items-center bg-muted p-4 text-center">
            {name}
          </div>
        )}
      </div>
    );
  },
});
