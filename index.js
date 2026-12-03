/**
 * Root entry: основной Expo Router + Android-виджет хендлер.
 * `package.json main` указывает на этот файл,
 * react-native-android-widget грузит его, когда системе надо отрендерить виджет.
 *
 * Порядок важен: registerWidgetTaskHandler обязан выполниться ДО
 * expo-router/entry (см. docs библиотеки, раздел «Register widget task handler
 * (Expo + Expo Router)» — expo-router/entry импортируется последним).
 */
import { registerWidgetTaskHandler } from 'react-native-android-widget';

import { widgetTaskHandler } from './src/widgets/widget-task-handler';
import { registerScheduleNotificationService } from './src/notifications/schedule-notification';

registerScheduleNotificationService();
registerWidgetTaskHandler(widgetTaskHandler);

import 'expo-router/entry';
