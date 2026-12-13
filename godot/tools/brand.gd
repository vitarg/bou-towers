extends SceneTree

# The launcher composites these two layers under a mask of its own.
# All important shapes fit in the central 66 dp of a 108 dp adaptive icon.
const SKY = """
<defs>
 <linearGradient id="sky" x1="0" x2="0.22" y1="0" y2="1">
  <stop stop-color="#122534"/><stop offset=".46" stop-color="#217e86"/><stop offset="1" stop-color="#c1dfb8"/>
 </linearGradient>
 <linearGradient id="sun" x1="0" x2=".28" y1="0" y2="1">
  <stop stop-color="#fff8b4"/><stop offset="1" stop-color="#ffac42"/>
 </linearGradient>
</defs>
<path fill="url(#sky)" d="M0 0H432V432H0Z"/>
<circle cx="151" cy="169" r="52" fill="url(#sun)"/>
<path fill="#9ad7ca" d="M0 179L57 125L116 186L143 152L231 241L308 158L341 191L387 147L432 195V370H0Z"/>
<path fill="#50878c" d="M0 214L61 169L89 184L132 137L181 196L213 213L276 158L291 171L320 139L363 184L401 151L432 204V380H0Z"/>
<path fill="#2c5e70" d="M13 262L132 137L108 195L124 185L93 240ZM242 265L320 139L307 194L325 179L353 225Z"/>
<path fill="#ffefcb" d="M90 183L132 137L172 185L143 166L146 179L129 165L109 188L116 164ZM289 174L320 139L359 181L327 160L332 177L318 162L303 186L305 164Z"/>
<path fill="#193949" d="M0 189L65 261L109 208L181 275L240 221L279 249L346 202L362 209L432 146V432H0Z"/>
<path fill="#142834" d="M0 224L99 279L202 249L274 273L364 222L432 213V432H0Z"/>
<path fill="#0c202a" d="M0 328L96 295L146 289L198 296L300 277L432 290V432H0Z"/>
<path fill="#296363" d="M48 266L93 256L114 291L159 297L134 312L65 307ZM269 290L375 258L341 310L285 315Z"/>
<path fill="#66aba0" d="M98 289L171 293L166 303L121 297ZM267 289L343 280L331 289L259 304Z"/>
<path fill="#0b1d29" d="M0 312L110 308L157 324L246 298L305 308L369 284L432 304V432H0Z"/>
"""
const TOWER = """
<path stroke="#102231" stroke-width="11" stroke-linejoin="round" fill="#192d35" d="M154 310L176 180L160 179V162L172 160V148H183V136H193V123H205V112H226V123H239V136H250V148H261V160H273V179H259L283 310L237 327Z"/>
<path fill="#f3bd6a" d="M154 310L176 178H259L283 310L237 327Z"/>
<path fill="#c27c3e" d="M227 183L259 178L283 310L237 327Z"/>
<path fill="#ffe5a0" d="M154 310L176 178L185 181L166 313Z"/>
<path stroke="#934c28" stroke-width="4" fill="none" d="M165 248L233 260L271 250M208 255L211 234M190 252L187 272M173 207L230 215L264 207M204 212L206 192M241 212L243 231M254 288L278 279M264 286L266 302"/>
<path stroke="#5c3025" stroke-width="7" d="M174 183L229 190L259 184"/>
<path fill="#12212b" d="M180 315L184 286Q200 263 215 290L214 322ZM198 228L210 230L209 246L197 243ZM242 226L253 222L255 238L244 242Z"/>
<path fill="#754027" d="M180 315L184 286Q190 278 197 277L192 293L191 318Z"/>
<path fill="#f7ad38" d="M160 163L228 171L273 163V179L228 187L160 179Z"/>
<path fill="#ffe5a0" d="M160 163L228 171V187L160 179Z"/>
<path fill="#bc3729" d="M160 163L172 158V148H183V136H193V123H205V112H226V123H239V136H250V148H261V159L273 163L228 173Z"/>
<path fill="#ed6041" d="M160 163L172 158V148H183V136H193V123H205V112H219L228 173Z"/>
<path stroke="#792724" stroke-width="5" fill="none" d="M173 153L226 158L261 153M184 140L223 145L250 140M194 127L222 130L239 127"/>
<path fill="#ffcf67" d="M205 112H226V119H205Z"/>
<path fill="#ac3024" d="M236 184L261 180L271 256L255 274L240 263Z"/>
<path fill="#ffaf46" d="M237 190L261 185L262 193L237 197ZM242 255L255 264L269 248L270 254L255 271L242 262Z"/>
<path fill="#ffe285" fill-rule="evenodd" d="M251 204L264 221L253 242L241 225ZM252 215L247 224L253 232L258 222Z"/>
<path fill="#10212a" d="M132 311L157 303L234 318L277 302L303 308L236 332L181 330Z"/>
"""
const MONO = """
<path fill="white" fill-rule="evenodd" d="M161 164H172V151H183V138H194V125H205V112H227V125H238V138H249V151H260V164H271V179H161ZM176 190H256L281 314H235V284Q216 258 197 284V314H151ZM209 208V232H223V208Z"/>
"""

func _initialize():
	var sky := SKY
	for tree in [[85,298,1.1],[107,316,.84],[335,294,1.2],[310,310,.78]]:
		sky += '<path transform="translate(%s %s) scale(%s)" fill="#0b2127" d="M0-108L-19-63H-12L-27-33H-16L-34 0H34L16-33H27L12-63H19Z"/>'%tree
	var args := OS.get_cmdline_user_args()
	if args.size() > 1:
		printerr("Usage: godot --headless -s tools/brand.gd [-- output-directory]")
		quit(1)
		return
	var folder := ProjectSettings.globalize_path("res://branding") if args.is_empty() else args[0]
	if DirAccess.make_dir_recursive_absolute(folder) != OK:
		push_error("Cannot create icon folder " + folder)
		quit(1)
		return
	for layer in [["background",sky,432,0], ["foreground",TOWER,432,0], ["mono",MONO,432,0],
			["launcher",sky+TOWER,192,63], ["icon",sky+TOWER,1024,63]]:
		if not write(folder,layer[0],layer[1],layer[2],layer[3]):
			push_error("Cannot write " + layer[0])
			quit(1)
			return
	quit()

func write(folder: String, key: String, data: String, width: int, margin: int) -> bool:
	var svg := '<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="%d %d %d %d">%s</svg>'%[
		width,width,margin,margin,432-2*margin,432-2*margin,data]
	var img := Image.new()
	return img.load_svg_from_string(svg)==OK and img.save_png(folder.path_join(key+".png"))==OK
