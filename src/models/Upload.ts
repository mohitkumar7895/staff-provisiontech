import { createMysqlModel } from "@/lib/mysqlModel";

export interface IUpload {
  _id?: string;
  fileName: string;
  originalName: string;
  mimeType: string;
  size: number;
  data: Buffer;
  createdAt?: Date;
}

const Upload = createMysqlModel<IUpload>({
  name: "Upload",
  table: "uploads",
  timestamps: true,
  columns: {
    fileName: { type: "string", required: true },
    originalName: { type: "string", required: true },
    mimeType: { type: "string", required: true },
    size: { type: "number", required: true },
    data: { type: "buffer", required: true },
  },
});

export default Upload;
