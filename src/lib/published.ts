export const publishedQuestions = {
    is_live: true,
    needs_review: { $ne: true },
    needs_image_review: { $ne: true },
};

export const sscCglExam = /^SSC[\s_]+CGL(?:[\s_]|$)/i;
