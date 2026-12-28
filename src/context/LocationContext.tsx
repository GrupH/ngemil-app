import {
  LocationOffReason,
  PlaceInfo,
  reverseGeocode,
  useLocation,
} from "@/hooks/useLocation";
import { CoordsType } from "@/types/types";
import { createContext, useContext, useState } from "react";

interface LocationContextType {
  coords: CoordsType | null;
  name: string;
  fullName: string;
  isLoading: boolean;
  locationError: string | null;
  locationOffReason: LocationOffReason;
  retryLocation: () => void;
  selectCoords: (coords: CoordsType) => void;
  followUser: () => void;
  isManual: boolean;
}

const LocationContext = createContext<LocationContextType>({
  coords: null,
  name: "Active Location",
  fullName: "Active Location",
  isManual: false,
  isLoading: true,
  locationError: null,
  locationOffReason: null,
  retryLocation: () => {},
  selectCoords: () => {},
  followUser: () => {},
});

function LocationProvider({ children }: { children: React.ReactNode }) {
  const [isManual, setManual] = useState<boolean>(false);
  const [manualCoords, setManualCoords] = useState<CoordsType | null>(null);
  const [manualInfo, setManualInfo] = useState<PlaceInfo | null>(null);

  const {
    coords: gps,
    loading,
    error: gpsError,
    locationOffReason: gpsOffReason,
    retry: retryLocation,
    fullName: gpsFullName,
    name: gpsName,
  } = useLocation(!isManual);

  const selectCoords = async (coords: CoordsType) => {
    setManual(true);
    setManualCoords(coords);
    setManualInfo(null);

    const locResult = await reverseGeocode(coords);

    if (locResult) setManualInfo(locResult);
  };

  const followUser = () => {
    setManual(false);
    setManualCoords(null);
    setManualInfo(null);
  };

  const coords = isManual ? manualCoords : gps;
  const name = isManual ? (manualInfo?.name ?? "Selected Location") : gpsName;
  const fullName = isManual
    ? (manualInfo?.fullName ?? "Selected Location")
    : gpsFullName;
  const isLoading = isManual ? manualInfo === null : loading;
  const locationError = isManual ? null : gpsError;
  const locationOffReason = isManual ? null : gpsOffReason;

  return (
    <LocationContext.Provider
      value={{
        coords,
        name,
        fullName,
        isLoading,
        locationError,
        locationOffReason,
        retryLocation,
        selectCoords,
        followUser,
        isManual,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
}

function useLocationContext() {
  const context = useContext(LocationContext);
  if (!context) throw new Error("Context is used outside of provider");
  return context;
}

export { LocationProvider, useLocationContext };
