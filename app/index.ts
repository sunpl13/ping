// 앱 진입점. 지오펜스 작업 정의(defineTask)를 라우트보다 먼저 실행해야
// 앱이 화면 없이 백그라운드에서 깨어날 때도 이벤트를 받는다.
import './src/geofence/native';
import './src/notify/boughtTask';
import 'expo-router/entry';
