-- Puts the Git activity, drawn by board.js into the file named by BOARD, before the first section.
function Pandoc(doc)
  local file = assert(io.open(os.getenv("BOARD")))
  local board = pandoc.RawBlock("html", file:read("a"))
  file:close()
  for i, block in ipairs(doc.blocks) do
    if block.t == "Header" and block.level == 2 then
      doc.blocks:insert(i, board)
      return doc
    end
  end
  error("the README has no section to put the Git activity before")
end
