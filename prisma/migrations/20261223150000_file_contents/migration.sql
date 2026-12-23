-- CreateTable
CREATE TABLE "FileBlob" (
    "storageKey" TEXT NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "FileBlob_pkey" PRIMARY KEY ("storageKey")
);

-- AddForeignKey
ALTER TABLE "FileBlob" ADD CONSTRAINT "FileBlob_storageKey_fkey" FOREIGN KEY ("storageKey") REFERENCES "FileAsset"("storageKey") ON DELETE CASCADE ON UPDATE CASCADE;

-- Same rule as every other table: no access except for the owner the app connects as.
ALTER TABLE "FileBlob" ENABLE ROW LEVEL SECURITY;
