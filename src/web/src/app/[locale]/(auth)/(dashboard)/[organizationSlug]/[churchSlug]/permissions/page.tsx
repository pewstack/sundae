import { organizationRolesSection } from '@/libs/AppMenus';
import { createSettingsRedirect } from '@/libs/SettingsRedirect';

export default createSettingsRedirect(() => organizationRolesSection.path);
