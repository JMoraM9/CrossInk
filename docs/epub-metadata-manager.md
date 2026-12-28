# EPUB Metadata & Cover Manager

The optional **EPUB Metadata & Cover Manager** browser plugin edits an EPUB on
the reader's SD card from a phone or computer connected to the CrossInk web
portal. ZIP parsing and OPF edits run in the browser; the reader receives the
completed EPUB through its normal upload endpoint.

## Install

1. Enable **Settings → System → Plugins** on the reader.
2. Start **File Transfer → Join a Network** (or Create Hotspot).
3. Download this repository's `plugins/epub-metadata-manager/` folder.
4. Copy that folder to `/plugins/epub-metadata-manager/` on the SD card.
5. Open the reader's web portal and choose **File Manager**. The plugin card
   appears below the file manager.

## Use

1. Select **EPUB Metadata & Cover Manager** in File Manager.
2. Choose an EPUB from the list and press **Open book**.
3. Edit title, author, publisher, language, identifier, and description.
4. Optionally choose a JPEG, PNG, WebP, or GIF image as the replacement cover.
5. Press **Save changes to reader** and wait for the confirmation.

The plugin edits the EPUB package document and embedded cover image. It does
not rename the EPUB file. Keep the reader connected and the browser page open
until the upload finishes.

## Safety and limitations

- The plugin edits a copy in browser memory and uploads only after ZIP
  generation succeeds. The original file is not changed if parsing or ZIP
  generation fails.
- CrossInk's upload endpoint clears the cached EPUB layout and cover data when
  a book is replaced. Reading progress and preferences are held in separate
  stores, so they should remain available, but this behavior must be verified
  on the target firmware and with a backed-up test book before editing a
  frequently-read title.
- EPUB files are downloaded into browser memory and regenerated as a ZIP.
  Large books may need substantial free memory on the phone.
- Existing cover images are replaced in place. If an EPUB has no declared cover,
  a new cover item is added to the OPF manifest.
- This first version edits the first matching Dublin Core metadata element.
  Complex EPUBs with multiple creators, unusual package structures, encrypted
  resources, or non-standard cover declarations should be tested before use.
- The web portal has no password. Use it only on a trusted local network and
  stop File Transfer when finished.
