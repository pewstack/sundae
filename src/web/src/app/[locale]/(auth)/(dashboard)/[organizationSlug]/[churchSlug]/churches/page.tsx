import { churchesSection } from '@/libs/AppMenus';
import { createSettingsRedirect } from '@/libs/SettingsRedirect';

export default createSettingsRedirect(() => churchesSection.path);
