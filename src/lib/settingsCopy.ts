import { formatPlusPrice } from './plus/offerConfig';

export function settingsTermsDesc(commerceEnabled: boolean): string {
  return commerceEnabled ? 'Free play, Plus, and refunds' : 'How free play works';
}

export function settingsSupportDesc(commerceEnabled: boolean): string {
  return commerceEnabled
    ? 'Email support about play, saves, or Plus'
    : 'Questions, bugs, or saved progress';
}

export function settingsPlusDesc(hasPlus: boolean): string {
  return hasPlus
    ? 'Manage yearly plans and restore'
    : `Yearly plans from ${formatPlusPrice()}. Test checkout only.`;
}

export function settingsAboutRows(commerceEnabled: boolean): string {
  return [settingsTermsDesc(commerceEnabled), settingsSupportDesc(commerceEnabled)].join(' ');
}
