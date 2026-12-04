# Расписание ЧРТ

Мобильное приложение с расписанием занятий колледжа: пары для студентов и преподавателей, виджет на рабочий стол, постоянное уведомление и push-уведомления об изменениях.

Платформы: **Android** (основная), iOS, Web.

## Возможности

- **Расписание по дням** — недельная лента, свайпы, звонки с сервера, сплит-пары с подгруппами.
- **Обе роли** — студент (группа) и преподаватель (своё расписание), переключение в настройках.
- **Подгруппы** — фильтр «1 / 2 / обе» применяется и в приложении, и в виджете.
- **Виджет на рабочий стол** (Android) — пары на сегодня и завтра, подсветка идущей пары, кнопки переключения дня. Добавляется из настроек приложения (system pin prompt).
- **Постоянное уведомление** (Android) — пары на выбранный день (Сегодня / Завтра / Вчера), подсветка идущей пары, кнопки прямо в уведомлении. Живёт всегда, восстанавливается после перезагрузки.
- **Push-уведомления** об изменениях расписания.
- **Просмотр чужих расписаний** — списки преподавателей, групп и кабинетов с поиском и занятостью аудиторий.

## Стек

- [Expo SDK 57](https://expo.dev) / React Native 0.86 / React 19 + React Compiler (new architecture)
- [Expo Router](https://docs.expo.dev/router/introduction/) — навигация (нативные табы)
- TanStack Query + персистентность, expo-sqlite (localStorage-полифилл)
- [react-native-android-widget](https://github.com/sAleksovski/react-native-android-widget) — виджет
- **Кастомный local Expo module** (`modules/schedule-notification`) — постоянное уведомление: foreground service + RemoteViews, без зависимостей (notifee не использован)

## Структура

```
src/
  app/            — экраны (Expo Router: (schedule), (teachers), (rooms), peek, settings)
  api/            — клиент API: /api/week, /api/bells, пуши
  components/     — UI (карточки пар, настройки, онбординг)
  hooks/          — use-user, use-selected-group, use-subgroup, use-week, use-bells…
  widgets/        — Android-виджет (UI, хендлер, данные)
  notifications/  — постоянное уведомление (JS-сторона)
modules/
  schedule-notification/ — local Expo module: FGS + RemoteViews (Kotlin)
plugins/          — config-плагины (правила R8 и т.п.)
```

## Запуск

```bash
npm install
npx expo start          # dev-сервер
npx expo run:android    # локальная нативная сборка
npx expo lint && npx tsc --noEmit
```

Сборка релизного APK: `eas build --platform android --profile preview` (или локально: `eas build --local` — нужны JDK 17 + Android SDK/NDK 27).

Теги `v*` запускают сборку через CI.

## Особенности, о которых нужно помнить

1. **React Compiler и виджет**: файлы виджета обязаны начинаться с `"use no memo"` — библиотека собирает дерево виджета вызовом компонентов как функций, мемоизация ломает рендер (виджет становится прозрачным).
2. **R8 и реестр Expo-модулей**: `expo.modules.ExpoModulesPackageList` грузится рефлексией и удаляется минификацией — keep-правило добавляется плагином `plugins/keep-expo-package-list.ts`. Локальные Expo-модули регистрируются по **имени класса** (`requireNativeModule('ScheduleNotificationModule')`), не по `Name(...)`.
3. **RemoteViews**: в лэйаутах уведомления нельзя использовать произвольные `View` — только разрешённый набор (TextView, LinearLayout, ImageView и т.д.); большие битмапы в уведомлениях не проходят через Binder на части прошивок ( поэтому контент — текст/RemoteViews).
4. **OTA**: `runtimeVersion` привязан к `appVersion` — JS-обновления ставятся только на совпадающие нативные версии; нативные изменения требуют пересборки.

## Источники данных

- Расписание: `push.schrt.ru` (`/api/week`, `/api/bells`) — репозиторий [rvnzz/pushtt](https://github.com/rvnzz/pushtt)
- Пуш-сервер: тот же `pushtt`

## Лицензия

MIT
