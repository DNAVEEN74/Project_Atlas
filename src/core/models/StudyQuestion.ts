import mongoose, { Schema, type Model, type Types } from 'mongoose';

interface StudyQuestion {
    user_id: Types.ObjectId;
    question_id: Types.ObjectId;
    note?: string;
    review_due_at?: Date;
    review_interval_days?: number;
    updated_at: Date;
}

const schema = new Schema<StudyQuestion>({
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    question_id: { type: Schema.Types.ObjectId, ref: 'Question', required: true },
    note: { type: String, maxlength: 4000 },
    review_due_at: { type: Date },
    review_interval_days: { type: Number },
}, { timestamps: { createdAt: false, updatedAt: 'updated_at' } });

schema.index({ user_id: 1, question_id: 1 }, { unique: true });
schema.index({ user_id: 1, review_due_at: 1 });

export default (mongoose.models.StudyQuestion as Model<StudyQuestion> | undefined) ||
    mongoose.model<StudyQuestion>('StudyQuestion', schema);
