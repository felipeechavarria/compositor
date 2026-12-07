// Diccionario base para el buscador de rimas.
// sust: sustantivos/adjetivos (se generan plurales automáticamente)
// otras: palabras que no se pluralizan (adverbios, pronombres, formas verbales irregulares)
// ar / er / ir: verbos regulares (se conjugan completos)
// arCambio: verbos -ar con presente irregular (se conjuga todo menos el presente)
// irreg: verbos irregulares (solo infinitivo, gerundio -ar e imperfecto)
window.PALABRAS = {
sust: `
amor corazón canción razón pasión ilusión emoción traición perdón dolor calor color sabor valor temor rumor honor favor
señor flor sol mar luz paz voz cruz ley rey piel miel sed red pared ciudad verdad libertad soledad maldad bondad lealtad
amistad realidad eternidad oscuridad claridad felicidad humildad vanidad ansiedad tempestad voluntad necesidad sociedad
universidad juventud virtud salud actitud gratitud multitud inquietud esclavitud quietud plenitud lentitud
noche día tarde madrugada semana mes año siglo momento instante segundo minuto hora tiempo vida muerte suerte destino
camino calle barrio pueblo campo monte montaña río lago playa arena ola viento lluvia tormenta trueno rayo nube cielo
estrella luna planeta mundo universo tierra fuego agua aire hielo nieve niebla sombra mañana invierno verano otoño
primavera alba aurora ocaso horizonte paisaje desierto selva bosque jardín rosa clavel lirio árbol hoja rama raíz semilla
fruto manzana fresa limón naranja uva vino café pan sal azúcar leche chocolate cerveza trago copa botella vaso
casa hogar puerta ventana techo cama mesa silla espejo cuadro foto carta papel lápiz libro cuaderno página tinta pluma
llave candado reja cárcel celda jaula muro puente torre castillo palacio templo iglesia altar cementerio tumba
cuerpo alma mente espíritu cabeza cara boca labio lengua diente ojo mirada oído oreja nariz cuello hombro brazo mano dedo
uña pecho espalda cintura cadera pierna rodilla pie sangre hueso vena latido aliento suspiro sudor lágrima llanto
risa sonrisa beso abrazo caricia mirada palabra silencio grito susurro secreto mentira promesa juramento recuerdo
olvido deseo sueño pesadilla miedo rabia odio celo envidia orgullo culpa pena gloria fama poder dinero oro plata
diamante joya perla cadena anillo collar corona trono reino imperio guerra batalla lucha pelea golpe herida cicatriz
arma bala pistola espada escudo flecha cañón bomba tiro disparo soldado guerrero héroe villano rebelde guardián
ángel demonio diablo dios santo cielo infierno paraíso pecado milagro oración fe esperanza destino karma
hombre mujer niño niña chico chica joven viejo vieja padre madre hijo hija hermano hermana abuelo abuela familia
amigo amiga enemigo enemiga novio novia esposo esposa amante compañero compañera vecino vecina pana parcero socio
gente pueblo nación patria bandera frontera país continente
música canción ritmo melodía armonía rima verso estrofa coro letra poema poesía poeta cantante artista músico
guitarra piano tambor bajo violín flauta trompeta micrófono micro bocina parlante disco tema pista beat flow rap
escena tarima concierto público aplauso fiesta baile rumba parranda farra noche vacilón
carro moto bus tren avión barco camión rueda motor gasolina viaje vuelo maleta ruta carretera esquina semáforo
teléfono celular mensaje llamada pantalla red internet video canal
trabajo empleo negocio oficina jefe patrón esfuerzo sacrificio sudor éxito fracaso triunfo derrota meta sueño
lugar altar azar collar pilar militar familiar particular popular singular regular
mujer placer poder deber ayer amanecer atardecer anochecer taller
acción atención condición creación decisión dirección educación función generación imaginación información
inspiración intención misión obsesión ocasión opinión posición presión prisión reacción relación religión
revolución sensación situación solución tradición tentación visión vocación explosión confusión conclusión
depresión millón balón ladrón campeón león camión rincón botón cajón jamón melón salón sillón talón montón
buzón ratón tiburón escalón pantalón callejón corazón dragón ilusión perdición canción
mente frente fuente puente diente serpiente corriente presente ausente valiente caliente inocente diferente
consciente inconsciente demente potente urgente paciente ambiente suficiente transparente indiferente pendiente
locura cordura ternura dulzura amargura altura aventura armadura basura blancura captura criatura cultura
figura fractura hermosura llanura negrura postura tortura textura cura dura pura oscura segura madura
grito mito rito delito infinito bendito maldito favorito
alegría melodía fantasía energía agonía compañía policía sabiduría rebeldía valentía osadía fotografía
tecnología filosofía ironía cobardía lejanía tiranía porquería tontería
pez nuez juez niñez vejez timidez sencillez rapidez estupidez lucidez madurez honradez desnudez
final total natural normal ideal real mortal fatal brutal genial especial social mental animal cristal metal
portal ritual puñal señal canal general capital criminal infernal original personal
fácil difícil útil inútil frágil ágil móvil perfil abril fusil marfil reptil civil hostil infantil juvenil sutil
hermoso hermosa peligroso peligrosa misterioso misteriosa furioso glorioso orgulloso orgullosa precioso preciosa
famoso famosa nervioso ansioso celoso celosa poderoso poderosa silencioso silenciosa
amante gigante diamante instante elegante brillante distante importante constante interesante errante
caminante restaurante
bonito bonita lindo linda feo fea grande pequeño pequeña nuevo nueva loco loca triste alegre feliz fuerte débil
libre falso falsa verdadero sincero sincera eterno eterna perdido perdida dormido despierto despierta
negro negra blanco blanca rojo roja azul verde amarillo gris dorado dorada oscuro claro clara
frío fría caliente tibio dulce amargo amarga suave duro salvaje tranquilo tranquila lento lenta rápido rápida
rico rica pobre humilde sencillo sencilla raro rara único única solo sola vacío vacía lleno llena
bueno buena malo mala mejor peor primero primera último última profundo profunda alto alta bajo baja
cansado cansada callado callada borracho borracha herido herida vivo viva muerto muerta
cuento canto llanto manto encanto espanto santo quebranto
momento lamento tormento sentimiento pensamiento movimiento argumento cemento elemento firmamento
monumento talento intento invento aliento viento cuento acento
espejo consejo reflejo viejo lejos
destello cabello cuello sello huella estrella botella doncella centella
fuego juego luego ruego
cielo suelo vuelo duelo consuelo anhelo hielo pelo velo
llama dama cama fama trama rama drama alarma calma palma alma arma karma
ciencia conciencia paciencia presencia esencia violencia inocencia ausencia experiencia existencia
historia memoria gloria victoria euforia trayectoria
espacio palacio despacio
ritmo abismo cinismo egoísmo destino camino vecino divino asesino
fantasma enigma dogma estigma sistema problema dilema poema tema emblema esquema
bandido bandida latido sonido sentido olvido gemido ruido nido vestido
oído mundo segundo profundo vagabundo moribundo rotundo fecundo
`,
otras: `
yo tú él ella ellos ellas nosotros nosotras ustedes usted vos mí ti sí no ya más menos muy tan tanto tanta mucho mucha
poco poca nada nadie algo alguien todo toda siempre nunca jamás también tampoco aquí allí allá acá ahí ahora antes después
luego pronto tarde temprano hoy ayer aún todavía quizás acaso además casi bien mal así como cuando donde porque pues aunque
mientras hasta desde hacia contra según sin con por para entre sobre tras ante durante encima debajo delante detrás afuera
adentro arriba abajo lejos cerca deprisa demasiado bastante apenas adiós hola gracias amén ojalá
lentamente suavemente realmente simplemente totalmente finalmente solamente eternamente
soy eres es somos son era eras éramos eran fui fuiste fue fuimos fueron seré será serás seremos serán sería serías
seríamos serían sea seas sean siendo sido
voy vas va vamos van iba ibas íbamos iban iré irás irá iremos irán iría vaya vayas vayan yendo ido
estoy estás está estamos están estuve estuviste estuvo estuvieron estaré estará estaría esté estés estén
tengo tienes tiene tenemos tienen tuve tuviste tuvo tuvieron tendré tendrás tendrá tendremos tendrán tendría tendrías
tenga tengas tengan teniendo tenido
hago haces hace hacemos hacen hice hiciste hizo hicieron haré harás hará haremos harán haría harías haga hagas hagan
haciendo hecho
digo dices dice decimos dicen dije dijiste dijo dijeron diré dirás dirá diría diga digas digan diciendo dicho
puedo puedes puede podemos pueden pude pudiste pudo pudieron podré podrás podrá podría podrías pueda puedas pudiendo podido
quiero quieres quiere queremos quieren quise quisiste quiso quisieron querré querrás querrá querría quiera quieras
queriendo querido
sé sabes sabe sabemos saben supe supiste supo supieron sabré sabrás sabrá sabría sepa sepas sabiendo sabido
vengo vienes viene venimos vienen vine viniste vino vinieron vendré vendrás vendrá vendría venga vengas viniendo venido
pongo pones pone ponemos ponen puse pusiste puso pusieron pondré pondrá pondría ponga poniendo puesto
salgo sales sale salimos salen salí saliste salió salieron saldré saldrá saldría salga saliendo salido
veo ves ve vemos ven vi viste vio vieron veré verás verá vería vea veas veía veías veían viendo visto
doy das da damos dan di diste dio dieron daré dará daría dé des den
traigo traes trae traje trajiste trajo traeré traería traiga trayendo traído
caigo caes cae caí caíste cayó cayeron caeré caería caiga cayendo caído
oigo oyes oye oí oíste oyó oyeron oiré oiría oiga oyendo oído
leo lees lee leí leíste leyó leyeron leeré leería lea leyendo leído
creo crees cree creí creíste creyó creyeron creeré creería crea creyendo creído
río ríes ríe reí reíste rio reiré reiría ría riendo reído sonrío sonríes sonríe sonrió sonriendo
pienso piensas piensa piensan piense sientes siente sienten sentí sintió sintieron sentiré sentiría sienta
sintiendo sentido duermo duermes duerme duermen dormí durmió durmieron dormiré dormiría duerma durmiendo dormido
muero mueres muere mueren morí murió murieron moriré moriría muera muriendo
pido pides pide piden pedí pidió pidieron pediré pediría pida pidiendo pedido
sigo sigues sigue siguen seguí siguió siguieron seguiré seguiría siga siguiendo seguido
miento mientes miente mintió mintiendo mentido
vuelvo vuelves vuelve volvemos vuelven volví volvió volvieron volveré volvería vuelva volviendo vuelto
pierdo pierdes pierde perdemos pierden perdí perdió perdieron perderé perdería pierda perdiendo
entiendo entiendes entiende entendí entendió entenderé entendería entienda entendiendo entendido
muevo mueves mueve moví movió moveré movería mueva moviendo movido
conozco conoces conoce conocí conoció conoceré conocería conozca conociendo conocido
parezco pareces parece parecí pareció pareceré parecería parezca pareciendo parecido
nazco naces nace nací nació naceré nacería nazca naciendo nacido
crezco creces crece crecí creció creceré crecería crezca creciendo crecido
merezco mereces merece merecí mereció mereceré merecería merezca mereciendo merecido
ofrezco ofreces ofrece ofrecí ofreció ofrecido agradezco agradece agradecido
juego juegas juega juegan juegue cuentas cuenta cuentan vuelas vuela vuelan sueñas sueña sueñan
muestro muestra pruebo prueba recuerdas recuerda recuerdan encuentras encuentra encuentran cuesta
empiezo empiezas empieza empiezan comienzo comienza cierro cierras cierra cierran despiertas despiertan
tiemblo tiembla confieso confiesa niego niega cuelgo cuelga envío envías envía envían confío confías confía
guío guía continúo continúa actúo actúa
ando andas anda andamos andan anduve anduvo andaré andaría ande
rompo rompes rompe rompí rompió romperé rompería rompa rompiendo roto
abro abres abre abrí abrió abriré abriría abra abriendo abierto
escribo escribes escribe escribí escribió escribiré escribiría escriba escribiendo escrito
descubro descubre descubrí descubrió descubierto cubierto
construyo construye construyó construido destruyo destruye destruyó destruido huyo huye huyó huyendo huido
incluyo incluye incluido conduzco conduce condujo conducido produzco produce produjo producido
elijo eliges elige eligió elegido protejo protege protegido escojo escoge escogido
dirijo dirige dirigido exijo exige exigido finjo finge fingido muerdo muerde mordido
`,
ar: `
amar cantar bailar llorar gritar mirar besar abrazar buscar llamar llegar pasar quedar dejar llevar tomar hablar esperar
trabajar estudiar cambiar caminar saltar luchar ganar matar brillar alumbrar iluminar respirar suspirar olvidar lograr
mandar marcar sacar tocar tirar botar fumar invitar visitar viajar navegar nadar flotar bajar entrar terminar acabar
celebrar festejar gozar disfrutar rezar orar perdonar castigar ayudar salvar curar sanar cuidar guardar ocultar callar
escuchar preguntar contestar explicar enseñar firmar pintar dibujar grabar rimar rapear improvisar crear inventar
imaginar inspirar desear necesitar intentar tratar odiar extrañar adorar admirar enamorar ilusionar emocionar soportar
aguantar arrastrar levantar gastar pagar cobrar comprar robar engañar traicionar jurar quitar dudar fallar triunfar
brindar chocar quemar apagar bañar mojar secar lavar limpiar peinar preparar cocinar cosechar madurar durar parar
frenar acelerar manejar arrancar alcanzar avanzar lanzar girar pisar cruzar observar notar llenar sudar sangrar
asustar espantar cansar descansar arreglar dañar juntar separar casar enredar atar amarrar abandonar rechazar aceptar
tolerar declarar charlar conversar narrar condenar juzgar acusar culpar justificar asesinar disparar apuntar coronar
reinar dominar controlar manipular arriesgar destacar resaltar elevar aterrizar despegar escapar entregar regalar donar
prestar alejar acercar abrazar alegrar amargar animar anunciar arrebatar atrapar aplastar borrar calmar
cargar clavar conquistar contemplar dedicar derrotar desnudar destrozar dibujar
enfrentar engordar entrenar escalar estallar evitar exagerar fracasar golpear gozar habitar importar
jalar ladrar lastimar liberar limitar llamar luchar mezclar morar nombrar ocupar pelear pesar practicar pronunciar
provocar reclamar regresar sobrar sospechar superar tapar terminar tumbar usar vengar
votar
`,
arCambio: `
pensar soñar volar recordar encontrar contar mostrar probar costar acostar jugar empezar comenzar cerrar despertar
negar regar rogar colgar cegar tropezar confesar calentar temblar gobernar sembrar nevar acertar atravesar apostar soltar
rodar sonar reventar enviar confiar guiar variar vaciar continuar actuar acordar almorzar forzar esforzar quebrar desafiar
`,
er: `
comer beber correr aprender vender temer meter barrer toser deber ceder sorprender comprender responder esconder
prender depender ofender suceder exceder proceder coser lamer sorber prometer cometer someter
`,
ir: `
vivir subir decidir partir sufrir unir recibir existir insistir resistir permitir compartir cumplir dividir discutir
asistir admitir ocurrir persuadir aplaudir invadir añadir confundir difundir fundir definir latir batir escupir sacudir hundir
`,
irreg: `
tener poner hacer decir venir salir querer poder saber caber valer traer caer oír estar andar dar sentir dormir morir
pedir seguir servir vestir repetir mentir preferir perder entender volver mover llover doler oler conocer parecer
nacer crecer merecer ofrecer agradecer conducir traducir producir construir destruir huir incluir leer creer poseer
reír sonreír elegir corregir proteger escoger coger dirigir exigir fingir romper abrir escribir describir descubrir
cubrir morder torcer componer suponer proponer imponer exponer detener mantener obtener contener sostener retener
prevenir convenir satisfacer deshacer bendecir maldecir predecir atraer distraer advertir convertir divertir herir
competir despedir medir impedir rendir conseguir perseguir encender defender extender tender ser ir ver
`
};
