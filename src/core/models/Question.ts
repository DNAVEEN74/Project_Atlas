import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IQuestion extends Document {
    text: string;
    image?: string;                     // R2 URL
    options: Array<{
        id: string;                       // "A","B","C","D"
        text: string;
        image?: string;
    }>;
    correct_option: string;             // "A"|"B"|"C"|"D"
    solution?: string;
    hint?: string;

    subject: 'QUANT' | 'REASONING';
    pattern: string;                    // "percentage", "geometry_circles"
    topic?: string;
    subtopic?: string;
    difficulty: 'EASY' | 'MEDIUM' | 'HARD';

    question_number: number;              // globally assigned by the importer

    source: {
        exam: string;                     // "SSC CGL 2024"
        year: number;
        shift: string;                    // "Tier 1 - 09.09.2024 Shift 1"
        file_name?: string;
        question_id?: string;
        question_number?: number;
        pages?: number[];
    };
    import_key?: string;
    import_source_key?: string;
    archived_at?: Date | null;
    verification?: {
        status: 'verified';
        method: 'source_answer_marker';
        page: number;
        marker: string;
        marker_color: 'green';
    };

    stats: {                            // updated periodically via aggregation
        attempt_count: number;
        accuracy_rate: number;            // 0-1
        avg_time_ms: number;
    };

    is_live: boolean;                   // replaces COLD/OBSERVATION/CALIBRATION/VERIFIED
    needs_review: boolean;
    needs_image_review: boolean;        // question has image content needing manual review
    created_at: Date;
}

const QuestionSchema: Schema = new Schema(
    {
        text: { type: String, default: '', required(this: IQuestion) { return !this.image; } },
        image: { type: String },
        options: [
            {
                id: { type: String, required: true }, // "A","B","C","D"
                text: { type: String, default: '', required(this: { image?: string }) { return !this.image; } },
                image: { type: String },
            },
        ],
        correct_option: { type: String, required: true },
        solution: { type: String },
        hint: { type: String },

        subject: {
            type: String,
            enum: ['QUANT', 'REASONING'],
            required: true
        },
        pattern: { type: String, required: true, index: true },
        topic: { type: String },
        subtopic: { type: String },
        difficulty: {
            type: String,
            enum: ['EASY', 'MEDIUM', 'HARD'],
            required: true
        },

        question_number: { type: Number, index: true },

        source: {
            exam: { type: String, required: true },
            year: { type: Number, required: true },
            shift: { type: String, required: true },
            file_name: { type: String },
            question_id: { type: String },
            question_number: { type: Number },
            pages: { type: [Number], default: undefined },
        },
        import_key: { type: String, unique: true, sparse: true },
        import_source_key: { type: String, unique: true, sparse: true },
        archived_at: { type: Date, index: true },
        verification: {
            type: new Schema({
                status: String,
                method: String,
                page: Number,
                marker: String,
                marker_color: String,
            }, { _id: false }),
            default: undefined,
        },

        stats: {
            attempt_count: { type: Number, default: 0 },
            accuracy_rate: { type: Number, default: 0 },
            avg_time_ms: { type: Number, default: 0 },
        },

        is_live: { type: Boolean, default: false, index: true },
        needs_review: { type: Boolean, default: true, index: true },
        needs_image_review: { type: Boolean, default: false, index: true },
    },
    { timestamps: { createdAt: 'created_at', updatedAt: false } }
);

// Indexes:
// { is_live: 1, subject: 1, pattern: 1, difficulty: 1 }  — browse query
QuestionSchema.index({ is_live: 1, subject: 1, pattern: 1, difficulty: 1 });
// { is_live: 1, 'source.year': -1 }                      — year filter
QuestionSchema.index({ is_live: 1, 'source.year': -1 });
// { needs_review: 1, is_live: 1 }                         — admin queue
QuestionSchema.index({ needs_review: 1, is_live: 1 });
// { pattern: 1, question_number: 1 }                      — pattern navigation
QuestionSchema.index({ pattern: 1, question_number: 1 });

const Question: Model<IQuestion> =
    mongoose.models.Question || mongoose.model<IQuestion>('Question', QuestionSchema);

export default Question;
