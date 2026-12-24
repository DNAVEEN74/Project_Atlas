import mongoose, { Schema, type Model, type Types } from 'mongoose';

interface StudyCollection {
    user_id: Types.ObjectId;
    name: string;
    name_key: string;
    question_ids: Types.ObjectId[];
}

const schema = new Schema<StudyCollection>({
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, maxlength: 80 },
    name_key: { type: String, required: true, maxlength: 80 },
    question_ids: [{ type: Schema.Types.ObjectId, ref: 'Question' }],
});

schema.index({ user_id: 1, name_key: 1 }, { unique: true });

export default (mongoose.models.StudyCollection as Model<StudyCollection> | undefined) ||
    mongoose.model<StudyCollection>('StudyCollection', schema);
