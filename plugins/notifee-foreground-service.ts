import { withAndroidManifest, type ConfigPlugin } from 'expo/config-plugins';

/**
 * notifee Foreground Service: на Android 14+ (API 34) сервис обязан объявить
 * foregroundServiceType и обоснование specialUse, иначе запуск FGS кидает
 * SecurityException. Сервис объявляется с tools:replace, потому что сам notifee
 * вливает <service android:name="app.notifee.core.ForegroundService"> без типа.
 */
const NOTIFEE_SERVICE = 'app.notifee.core.ForegroundService';

const SPECIAL_USE_SUBTYPE =
  'Постоянное уведомление с расписанием занятий: отображение пар на выбранный день по запросу пользователя';

const notifeeForegroundService: ConfigPlugin = (config) =>
  withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    manifest.$ = { ...manifest.$, 'xmlns:tools': 'http://schemas.android.com/tools' };

    const application = Array.isArray(manifest.application)
      ? manifest.application
      : [manifest.application].filter(Boolean);
    if (!application[0]) return mod;

    const appBody = application[0];
    const services = (appBody['service'] ?? []) as Array<{
      $: { 'android:name': string; [key: string]: string };
      property?: Array<{ $: Record<string, string> }>;
    }>;

    const entry = {
      $: {
        'android:name': NOTIFEE_SERVICE,
        'android:foregroundServiceType': 'specialUse',
        'tools:replace': 'android:foregroundServiceType',
      },
      property: [
        {
          $: {
            'android:name': 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE',
            'android:value': SPECIAL_USE_SUBTYPE,
          },
        },
      ],
    };

    const existing = services.findIndex(
      (service) => service.$?.['android:name'] === NOTIFEE_SERVICE,
    );
    if (existing >= 0) services[existing] = entry;
    else services.push(entry);

    appBody['service'] = services;
    return mod;
  });

export default notifeeForegroundService;
