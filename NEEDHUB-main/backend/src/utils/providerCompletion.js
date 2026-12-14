const requiredDocumentTypes = ['aadhaar', 'pan'];

function getProviderCompletion(provider, user) {
  const address = user?.address || {};
  const personal = Boolean(
    user?.name
    && provider?.dateOfBirth
    && user?.profileImage
    && address.street
    && address.locality
    && address.city
    && address.district
    && /^7[5-7]\d{4}$/.test(address.pinCode || ''),
  );
  const professional = Boolean(
    provider?.categories?.length
    && provider?.subcategory
    && provider?.skills?.length
    && Number.isFinite(provider?.experience)
    && provider.experience >= 0
    && provider?.workDescription?.trim()
    && provider?.workingDays?.length
    && provider?.city
    && provider?.district
    && Number.isFinite(provider?.serviceRadius)
    && provider.serviceRadius > 0,
  );
  const charges = provider?.pricing || {};
  const pricing = ['hourlyCharges', 'dailyCharges', 'weeklyCharges', 'emergencyCharges']
    .some((key) => Number.isFinite(charges[key]) && charges[key] > 0);
  const submittedTypes = new Set((provider?.privateVerificationDocuments || []).map((document) => document.verificationType));
  const identity = requiredDocumentTypes.every((type) => submittedTypes.has(type));
  const sections = [
    { key: 'personal', label: 'Personal information', complete: personal },
    { key: 'professional', label: 'Professional information', complete: professional },
    { key: 'identity', label: 'Identity documents', complete: identity },
    { key: 'pricing', label: 'Pricing', complete: pricing },
  ];
  const completedSections = sections.filter((section) => section.complete).length;
  return {
    sections,
    percentage: Math.round((completedSections / sections.length) * 100),
    completedSections,
    totalSections: sections.length,
    complete: completedSections === sections.length,
    missing: sections.filter((section) => !section.complete).map((section) => section.label),
  };
}

function providerIsDiscoverable(provider, user) {
  const completion = getProviderCompletion(provider, user);
  return Boolean(
    user?.isActive
    && provider?.isApproved
    && provider?.profileCompletionStatus === 'complete'
    && provider?.verificationStatus === 'Verified'
    && completion.complete,
  );
}

module.exports = { getProviderCompletion, providerIsDiscoverable, requiredDocumentTypes };
