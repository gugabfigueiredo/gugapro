-- "Role, Company - dates – place": puts what follows " - " on a line of its own.
function Header(h)
  if h.level ~= 3 then return nil end
  for i, inline in ipairs(h.content) do
    if inline.t == "Str" and inline.text == "-" then
      local title, when = pandoc.Inlines {}, pandoc.Inlines {}
      for j, x in ipairs(h.content) do
        if j < i then title:insert(x) elseif j > i + 1 then when:insert(x) end
      end
      title:insert(pandoc.Span({ pandoc.Str "-", pandoc.Space() }, { class = "sep" }))
      title:insert(pandoc.Span(when, { class = "when" }))
      h.content = title
      return h
    end
  end
end
