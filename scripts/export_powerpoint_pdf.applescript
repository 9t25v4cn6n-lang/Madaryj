on run arguments
  if (count of arguments) is not 2 then error "Expected input PPTX path and output PDF path."
  set inputPath to item 1 of arguments
  set outputPath to item 2 of arguments
  tell application "Microsoft PowerPoint"
    activate
    open (POSIX file inputPath)
    set sourceDeck to active presentation
    save sourceDeck in (POSIX file outputPath) as save as PDF
    close sourceDeck saving no
  end tell
end run
