const cloudinary = require('../config/cloudinary');
const { success, failure } = require('../utils/apiResponse');

// ─── Tag → issue catalogue ───────────────────────────────────────────────────
// Maps Cloudinary auto-tags to human-readable home issues and NEEDHUB services.
// Cloudinary returns lowercase tags like "wall", "crack", "pipe", "leak", etc.
const TAG_MAP = [
  // Structural
  { tags: ['crack', 'wall crack', 'concrete crack', 'fracture', 'fissure'],
    issue: 'Wall / concrete crack detected', severity: 'high',
    category: 'Structural Repair', service: 'Masonry & Wall Repair',
    advice: 'Structural cracks should be evaluated by a professional. Left untreated, they can widen and compromise load-bearing integrity.' },
  { tags: ['mold', 'mould', 'fungus', 'moisture', 'damp', 'dampness', 'stain', 'discoloration'],
    issue: 'Dampness or mould growth detected', severity: 'high',
    category: 'Waterproofing', service: 'Waterproofing & Damp Treatment',
    advice: 'Moisture penetration can damage walls and affect air quality. Waterproofing treatment and ventilation checks are recommended.' },
  { tags: ['seepage', 'water stain', 'leak', 'leaking', 'drip'],
    issue: 'Water seepage or leak detected', severity: 'high',
    category: 'Plumbing', service: 'Plumbing Leak Repair',
    advice: 'Active leaks waste water and cause structural damage. A licensed plumber should inspect and repair the source.' },
  { tags: ['paint', 'peeling paint', 'chipped paint', 'flaking', 'blister'],
    issue: 'Peeling or damaged paint', severity: 'medium',
    category: 'Painting', service: 'Interior / Exterior Painting',
    advice: 'Peeling paint indicates moisture issues or surface degradation. Surface treatment and repainting will protect the wall.' },
  // Electrical
  { tags: ['wire', 'wiring', 'cable', 'electrical', 'socket', 'outlet', 'switchboard', 'sparks'],
    issue: 'Electrical wiring concern detected', severity: 'high',
    category: 'Electrical', service: 'Electrical Inspection & Repair',
    advice: 'Exposed or damaged wiring is a fire and electrocution hazard. Contact a certified electrician immediately.' },
  { tags: ['ceiling fan', 'fan', 'light fixture', 'bulb', 'tube light', 'fixture'],
    issue: 'Electrical fixture maintenance required', severity: 'low',
    category: 'Electrical', service: 'Electrical Fixture Servicing',
    advice: 'Faulty fixtures can cause intermittent failures or safety risks. A quick inspection can confirm everything is secure.' },
  // Plumbing
  { tags: ['pipe', 'pipeline', 'drain', 'drainage', 'tap', 'faucet', 'rust', 'corrosion'],
    issue: 'Plumbing or pipe issue detected', severity: 'medium',
    category: 'Plumbing', service: 'Plumbing Maintenance',
    advice: 'Corroded or damaged pipes should be replaced before they fail completely. A plumber can assess the full pipeline condition.' },
  { tags: ['water tank', 'tank', 'overhead tank', 'sump'],
    issue: 'Water storage system needs inspection', severity: 'low',
    category: 'Plumbing', service: 'Water Tank Cleaning & Repair',
    advice: 'Tanks should be cleaned annually and checked for cracks or contamination.' },
  // Flooring
  { tags: ['tile', 'tiles', 'floor', 'flooring', 'broken tile', 'cracked tile', 'grout'],
    issue: 'Flooring damage detected', severity: 'medium',
    category: 'Flooring', service: 'Tile & Floor Repair',
    advice: 'Cracked or loose tiles create trip hazards and allow moisture ingress under the floor surface.' },
  // Doors / Windows
  { tags: ['door', 'window', 'frame', 'glass', 'shutter', 'hinge', 'lock'],
    issue: 'Door or window maintenance required', severity: 'low',
    category: 'Carpentry', service: 'Carpentry & Woodwork',
    advice: 'Misaligned doors or cracked window frames affect security and weather sealing.' },
  // Ceiling / Roof
  { tags: ['ceiling', 'roof', 'roofing', 'plaster', 'fallen plaster', 'collapse'],
    issue: 'Ceiling or roof issue detected', severity: 'high',
    category: 'Structural Repair', service: 'Ceiling & Roof Repair',
    advice: 'Ceiling defects can indicate roof leaks above. Prompt inspection prevents further water ingress and plaster collapse.' },
  // AC / Appliances
  { tags: ['air conditioner', 'ac unit', 'split ac', 'hvac', 'cooling'],
    issue: 'Air conditioning unit needs servicing', severity: 'low',
    category: 'Appliance Service', service: 'AC Repair & Servicing',
    advice: 'Regular AC servicing improves efficiency and extends the unit\'s lifespan.' },
];

// General "home environment detected" fallback
const GENERAL_RESULT = {
  issue: 'Home environment analysed', severity: 'info',
  category: 'General Maintenance', service: 'Home Inspection',
  advice: 'No critical issues were detected automatically. Consider scheduling a professional home inspection for a thorough assessment.',
};

function matchTags(cloudinaryTags = []) {
  const lower = cloudinaryTags.map((t) => String(t).toLowerCase());
  const matched = [];
  const seenCategories = new Set();

  for (const entry of TAG_MAP) {
    const hit = entry.tags.some((keyword) =>
      lower.some((tag) => tag.includes(keyword) || keyword.includes(tag)),
    );
    if (hit && !seenCategories.has(entry.category)) {
      matched.push(entry);
      seenCategories.add(entry.category);
    }
  }
  return matched.length > 0 ? matched : [GENERAL_RESULT];
}

// ─── Upload helper ─────────────────────────────────────────────────────────────
function uploadToCloudinary(buffer, mimetype, options = {}) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'needhub/home-checks',
        resource_type: mimetype.startsWith('video/') ? 'video' : 'image',
        categorization: 'google_tagging',
        auto_tagging: 0.5,
        ...options,
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      },
    );
    stream.end(buffer);
  });
}

// ─── POST /api/home-check/analyse ─────────────────────────────────────────────
exports.analyse = async (req, res) => {
  const file = req.file;
  if (!file) return failure(res, 'No file uploaded', 400);

  const isVideo = file.mimetype.startsWith('video/');
  const isImage = file.mimetype.startsWith('image/');
  if (!isImage && !isVideo) return failure(res, 'Only image or video files are accepted', 400);

  let cloudResult;
  try {
    cloudResult = await uploadToCloudinary(file.buffer, file.mimetype, {
      // For videos, generate a thumbnail frame at 2 seconds
      ...(isVideo ? { eager: [{ start_offset: '2', format: 'jpg', width: 800, crop: 'scale' }] } : {}),
    });
  } catch (uploadError) {
    console.error('[home-check] Cloudinary upload error:', uploadError);
    return failure(res, 'File upload failed. Please try again.', 502);
  }

  // Collect all AI-generated tags
  const rawTags = [
    ...(cloudResult.tags || []),
    ...((cloudResult.info?.google_tagging?.tags || []).map((t) => t.tag)),
    ...((cloudResult.info?.detection?.tags || []).map((t) => t.tag)),
  ];

  const detectedIssues = matchTags(rawTags);
  const thumbnailUrl = isVideo
    ? (cloudResult.eager?.[0]?.secure_url || cloudResult.secure_url)
    : cloudResult.secure_url;

  return success(res, {
    fileType: isVideo ? 'video' : 'image',
    fileUrl: cloudResult.secure_url,
    thumbnailUrl,
    rawTags,
    issues: detectedIssues,
    analysedAt: new Date().toISOString(),
  }, 'Analysis complete');
};
