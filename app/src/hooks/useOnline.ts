import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';

/** 인터넷 연결 여부. 모르면 연결된 것으로 본다. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(
    () =>
      NetInfo.addEventListener((s) => {
        setOnline(s.isConnected !== false && s.isInternetReachable !== false);
      }),
    [],
  );
  return online;
}
