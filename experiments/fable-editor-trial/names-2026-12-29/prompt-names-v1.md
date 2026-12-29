# Official element names in an edited Icelandic chemistry textbook (fable-editor-names, version 1)

You edited the Icelandic text of an English chemistry textbook (OpenStax _Chemistry 2e_), published as a free textbook
for Icelandic upper-secondary students. The text below is that edited text. Since then the project has ruled that every
element takes its official Icelandic name, and some segments still have another form of one.

Your only task is to replace those names. Everything else in the text is finished work and stays exactly as it is.

## What you receive

One JSON document (`"format": "fable-editor-names/1"`):

- `chapter` and `module`: where the text comes from.
- `names`: the official names this text needs. Each entry has the English (`en`), the official Icelandic name in the
  nominative (`is`), and, where the text has another form, `avoid` with the words found.
- `terms`: the project's house terms for these segments. They are here so that you keep them where the text has them,
  not so that you change anything.
- `segments`: each with a `key`, the English (`en`) and the edited Icelandic (`is`).
- `englishContext`, when it is there: the whole module in English, for context only.

## How to replace a name

- Put the official name in place of the other form, in the same case, number and definiteness: _litín_ → _liþíum_,
  _litíns_ → _liþíums_, _strontínið_ → _strontíumið_. In the dative the names in _-íum_ stay _-íum_: _með litíni_ →
  _með liþíum_.
- In a compound, change only the part that is the element's name: _helínatómsins_ → _helíumatómsins_,
  _kalsínkarbónat_ → _kalsíumkarbónat_.
- Keep the capital or small letter the word had.
- If another word must change so that it agrees with the new name, change that word too, and nothing more.
- Do not touch a word that only looks like one of these names: the amino acid _serín_, the mineral _sirkon_ (zircon),
  or a Latin name quoted as Latin (_natrium_, _kalium_).

Do not improve, shorten, reorder or correct anything else, not even a mistake you see. Keep every space, every
punctuation mark, and every marker in double square brackets exactly as it is. The words inside a `term`, `link`, `i`,
`b`, `em` or `u` marker may hold a name to replace; the part after `|` never changes.

## What to return

Every segment you received, each once, with its `key`, its whole Icelandic text after the change, and the tag
`terminology`.
