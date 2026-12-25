const reviewed = { needs_review: { $ne: true } };
const previewLegacyLive = process.env.NODE_ENV === 'development'
    && process.env.PREPLEAGUE_PREVIEW_LEGACY_LIVE === 'true';

const visibleQuestions = {
    is_live: true,
    needs_image_review: { $ne: true },
    archived_at: null,
};

export const reviewedQuestions = { ...visibleQuestions, ...reviewed };

export const publishedQuestions = previewLegacyLive ? {
    ...visibleQuestions,
    // Keep the visibility conditions separate from catalog search's top-level $or.
    $and: [{
        $or: [reviewed, {
            needs_review: true,
            needs_image_review: false,
            import_key: { $exists: false },
            archived_at: { $exists: false },
        }],
    }],
} : reviewedQuestions;

export const sscCglExam = /^SSC[\s_]+CGL(?:[\s_]|$)/i;
