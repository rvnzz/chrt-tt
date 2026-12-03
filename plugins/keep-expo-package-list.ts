import { withDangerousMod, type ConfigPlugin } from 'expo/config-plugins';
/// <reference types="node" />
import fs from 'fs';
import path from 'path';

/**
 * R8 удаляет сгенерированный expo.modules.ExpoModulesPackageList:
 * класс загружается только рефлексией (Class.forName в ExpoModulesHelper),
 * а expo-modules-core содержит лишь -keepclassmembers, который не сохраняет
 * имя класса. Без этого правила реестр Expo-модулей пуст, и
 * requireNativeModule('...') кидает "Cannot find native module".
 */
const KEEP_RULE = '-keep class expo.modules.ExpoModulesPackageList { *; }';

const LOCAL_MODULE_KEEP_RULE =
  '-keep class expo.modules.schedulenotification.** { *; }';

const withExpoPackageListKeepRule: ConfigPlugin = (config) =>
  withDangerousMod(config, ['android', (mod) => {
    const proguardPath = path.join(
      mod.modRequest.projectRoot,
      'android',
      'app',
      'proguard-rules.pro',
    );

    let content = '';
    if (fs.existsSync(proguardPath)) {
      content = fs.readFileSync(proguardPath, 'utf8');
    }

    if (!content.includes('ExpoModulesPackageList')) {
      const updated = `${content.trimEnd()}\n\n# expo-modules: список модулей грузится рефлексией (ExpoModulesHelper)\n${KEEP_RULE}\n# локальные Expo-модули: R8-обфускация ломает регистрацию по имени\n${LOCAL_MODULE_KEEP_RULE}\n`;
      fs.mkdirSync(path.dirname(proguardPath), { recursive: true });
      fs.writeFileSync(proguardPath, updated);
    }

    return mod;
  }]);

export default withExpoPackageListKeepRule;
