-- Cuts the README down to the landing page's resume preview.
-- The name and contact lines go to the template; roles and projects become two lists.
local SECTIONS = { ["WORK EXPERIENCE"] = "Experience", ["PROJECTS"] = "Projects" }

function Pandoc(doc)
  local contact, body = pandoc.Blocks {}, pandoc.Blocks {}
  local section, items = nil, nil
  for _, block in ipairs(doc.blocks) do
    if block.t == "Header" and block.level == 1 then
      doc.meta.name = pandoc.MetaInlines(block.content)
    elseif block.t == "Header" and block.level == 2 then
      section = SECTIONS[pandoc.utils.stringify(block)] or "other"
      if section ~= "other" then
        items = pandoc.BulletList {}
        body:insert(pandoc.Header(2, section))
        body:insert(items)
        -- pandoc copies on insert, so remember where the list is.
        items = #body
      end
    elseif block.t == "Header" and section and section ~= "other" then
      local list = body[items]
      list.content:insert({ pandoc.Plain(block.content) })
      body[items] = list
    elseif not section then
      contact:insert(block)
    end
  end
  doc.meta.contact = pandoc.MetaBlocks(contact)
  doc.blocks = body
  return doc
end
