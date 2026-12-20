/* ==========================================================================
   TinkiPlay · Modo picante +18
   Suma cartas atrevidas (ex, ligues, intimidad con doble sentido) a
   Yo nunca nunca, Más probable, Reto/Verdad/Shot, Toman los que…,
   Papa Caliente y las Reglas globales. Nada explícito: preguntas
   directas para conocerse mejor y retos que siempre se pueden
   cambiar por un shot. Se activa desde el menú o con el Fueguito
   de Yo nunca nunca y Más probable, y siempre pide confirmar +18.
   Dura lo que dura la sesión del navegador.
   ========================================================================== */
(function () {
  'use strict';

  var PACKS = {
    // Para conocerse de verdad: honestas, reveladoras y con coqueteo
    yoNunca: [
      'Yo nunca nunca he tenido un crush con alguien de este grupo',
      'Yo nunca nunca he besado a alguien de este grupo',
      'Yo nunca nunca he pensado en cómo besaría alguien de esta mesa',
      'Yo nunca nunca he tenido un amigo con derechos',
      'Yo nunca nunca he vuelto con mi ex después de jurar que no',
      'Yo nunca nunca le he escrito a mi ex con unos tragos encima',
      'Yo nunca nunca he stalkeado a mi ex hasta las fotos de hace años',
      'Yo nunca nunca he seguido enamorado/a de alguien que ya tenía pareja',
      'Yo nunca nunca me he enamorado de un amigo o amiga',
      'Yo nunca nunca me he declarado y me dejaron en visto',
      'Yo nunca nunca he besado a dos personas en la misma noche',
      'Yo nunca nunca he tenido algo con alguien del trabajo o de la universidad',
      'Yo nunca nunca he tenido una cita por app que terminó mejor de lo que esperaba',
      'Yo nunca nunca he fingido que me gustaba un beso',
      'Yo nunca nunca he mandado una foto atrevida',
      'Yo nunca nunca he hecho una videollamada que se puso subida de tono',
      'Yo nunca nunca he tenido un ligue de una sola noche',
      'Yo nunca nunca he besado a alguien sin saber su nombre',
      'Yo nunca nunca me he escapado de una casa a escondidas en la mañana',
      'Yo nunca nunca he soñado algo atrevido con alguien de este grupo',
      'Yo nunca nunca he tenido una relación a escondidas',
      'Yo nunca nunca he sido el chape de alguien que tenía pareja',
      'Yo nunca nunca le he puesto los cuernos a alguien',
      'Yo nunca nunca he revisado el celular de mi pareja',
      'Yo nunca nunca he dicho "te amo" sin sentirlo',
      'Yo nunca nunca he terminado con alguien por mensaje',
      'Yo nunca nunca he usado una app de citas estando en una relación',
      'Yo nunca nunca me he quedado a dormir en la primera cita',
      'Yo nunca nunca he tenido algo con el ex de un amigo o amiga',
      'Yo nunca nunca he coqueteado con alguien solo para darle celos a otra persona',
      'Yo nunca nunca he mentido sobre cuántas personas he besado',
      'Yo nunca nunca he tenido un crush con un profe o un jefe',
      'Yo nunca nunca he escrito "estás despierto/a?" después de medianoche',
      'Yo nunca nunca he guardado un chat para releerlo cuando extraño a alguien',
      'Yo nunca nunca he tenido algo en un carro',
      'Yo nunca nunca me han encontrado en una situación comprometedora',
      'Yo nunca nunca he besado a alguien solo por un reto',
      'Yo nunca nunca he estado con alguien mucho mayor que yo',
      'Yo nunca nunca me ha gustado la pareja de un amigo o amiga',
      'Yo nunca nunca he tenido un "casi algo" que me dolió más que una relación',
      'Yo nunca nunca he borrado chats para que nadie los vea',
      'Yo nunca nunca he dado el primer beso yo, sin esperar a la otra persona',
      'Yo nunca nunca he tenido una noche que todavía no le cuento a nadie',
      'Yo nunca nunca he pensado que alguien de este grupo me tiene ganas',
      'Yo nunca nunca he aceptado una cita solo porque me invitaban la cuenta'
    ],
    masProbable: [
      '¿Quién es más probable que tenga un crush secreto en este grupo?',
      '¿Quién es más probable que se lance primero a dar el beso?',
      '¿Quién es más probable que vuelva con su ex esta semana?',
      '¿Quién es más probable que tenga un amigo con derechos ahora mismo?',
      '¿Quién es más probable que le escriba a su ex al salir de aquí?',
      '¿Quién es más probable que ligue en esta reunión?',
      '¿Quién es más probable que tenga más matches en Tinder?',
      '¿Quién es más probable que se enamore en una semana?',
      '¿Quién es más probable que se case con alguien que conoció de fiesta?',
      '¿Quién es más probable que tenga un pasado de ligues que no conocemos?',
      '¿Quién es más probable que bese a un desconocido esta noche?',
      '¿Quién es más probable que tenga a su ex guardado con otro nombre?',
      '¿Quién es más probable que tenga dos crushes a la vez?',
      '¿Quién es más probable que termine saliendo con alguien del grupo?',
      '¿Quién es más probable que sea el más intenso en una relación?',
      '¿Quién es más probable que borre los chats antes de que su pareja los vea?',
      '¿Quién es más probable que bese mejor?',
      '¿Quién es más probable que sea más romántico de lo que aparenta?',
      '¿Quién es más probable que coquetee para que le inviten un trago?',
      '¿Quién es más probable que tenga una relación a escondidas?',
      '¿Quién es más probable que se haya enamorado de un amigo o amiga?',
      '¿Quién es más probable que sea el que se queda pensando en el chat toda la noche?',
      '¿Quién es más probable que mande una foto atrevida al chat equivocado?',
      '¿Quién es más probable que tenga la cita más desastrosa?',
      '¿Quién es más probable que deje en visto a alguien que le gusta solo para hacerse el difícil?',
      '¿Quién es más probable que tenga un "casi algo" eterno?',
      '¿Quién es más probable que conquiste a alguien solo con la mirada?',
      '¿Quién es más probable que se quede a dormir en la primera cita?',
      '¿Quién es más probable que haya stalkeado a alguien de este grupo?',
      '¿Quién es más probable que tenga más ex de los que admite?',
      '¿Quién es más probable que haga una videollamada atrevida?',
      '¿Quién es más probable que se ponga celoso por un like?',
      '¿Quién es más probable que tenga un tipo ideal y nunca lo cumpla?',
      '¿Quién es más probable que se declare con unos tragos encima?',
      '¿Quién es más probable que tenga algo con alguien del trabajo?',
      '¿Quién es más probable que sea el más pegado en una relación?',
      '¿Quién es más probable que tenga un secreto amoroso que nos sorprendería?',
      '¿Quién es más probable que se escape de la reunión con alguien?',
      '¿Quién es más probable que perdone una infidelidad?',
      '¿Quién es más probable que tenga la mejor técnica para chapar?'
    ],
    verdad: [
      '¿Con quién de este grupo tendrías una cita?',
      '¿Cuál fue tu peor beso y con quién?',
      '¿Qué es lo más atrevido que has hecho en una primera cita?',
      '¿Volverías con tu ex? Responde en serio.',
      '¿Cuántas personas has besado este año?',
      '¿Qué es lo que más te atrae de alguien?',
      '¿Alguna vez te gustó alguien que tenía pareja?',
      '¿Cuál es el lugar más raro donde has besado a alguien?',
      '¿Qué foto de tu celular no podría ver tu mamá?',
      '¿Quién de aquí crees que besa mejor?',
      '¿Has tenido algo con alguien que conociste esa misma noche?',
      '¿Qué es lo que nunca harías en una relación?',
      '¿Cuál es tu fantasía de cita perfecta?',
      '¿Te has enamorado de un amigo o amiga?',
      '¿Qué le dirías a tu ex si estuviera aquí?',
      '¿Cuál ha sido tu ligue más vergonzoso?',
      '¿Qué es lo primero que te fijas cuando alguien te gusta?',
      '¿Has mentido sobre tu edad para ligar?',
      '¿A quién de aquí le darías un beso si tuvieras que elegir?',
      '¿Cuál es el mensaje más atrevido que has mandado?',
      '¿Has tenido una relación a escondidas?',
      '¿Qué canción pones para un momento romántico?',
      '¿Alguna vez te han dejado por mensaje?',
      '¿Cuál es tu tipo ideal? Describe a alguien de aquí si encaja.',
      '¿Qué es lo más loco que has hecho por alguien que te gustaba?'
    ],
    reto: [
      'Susúrrale un piropo al oído a quien elijas. Solo si esa persona acepta.',
      'Dale un beso en la mejilla a quien elijas. Solo si esa persona acepta.',
      'Lee en voz alta tu último chat con tu crush o tu ex.',
      'Muestra la última persona a la que le diste like en una app de citas.',
      'Haz tu mejor cara de seducción por 10 segundos sin reírte.',
      'Escríbele "pensé en ti" a la cuarta persona de tus chats. El grupo lee la respuesta.',
      'Baila sensual 15 segundos frente a la botella.',
      'Dile a alguien del grupo qué es lo que más te gusta de su físico.',
      'Haz una declaración de amor a quien tengas a tu izquierda, con voz de telenovela.',
      'Deja que el grupo lea tus últimos 3 mensajes con un corazón.',
      'Imita cómo ligas en una discoteca.',
      'Cuenta tu peor cita en 30 segundos.',
      'Siéntate en las piernas de quien elijas hasta tu próximo turno. Solo si esa persona acepta.',
      'Haz un brindis por tu ex, en serio y con cariño.',
      'Manda un audio diciendo "te extraño" a alguien que elija el grupo. Puedes vetar a familia y trabajo.',
      'Di tu frase para ligar más efectiva y pruébala con alguien del grupo.',
      'Deja que alguien revise tus fotos ocultas por 10 segundos.',
      'Ponle un apodo cariñoso a cada jugador.',
      'Haz 10 segundos de contacto visual intenso con quien elija el grupo.',
      'Describe tu beso ideal sin usar las manos para explicarlo.'
    ],
    toman: [
      'Toman los que han besado a alguien de este grupo.',
      'Toman los que todavía tienen fotos con su ex.',
      'Toman los que tienen una app de citas instalada.',
      'Toman los que han tenido un amigo con derechos.',
      'Toman los que le escribieron a alguien a las 3 de la mañana.',
      'Toman los que se han quedado a dormir en la primera cita.',
      'Toman los que han tenido un ligue de una noche.',
      'Toman los que tienen un crush en este momento.',
      'Toman los que siguen viendo las historias de su ex.',
      'Toman los que han besado a alguien en una fiesta este año.',
      'Toman los que han mandado una foto atrevida.',
      'Toman los que han mentido sobre dónde estaban para ver a alguien.',
      'Toman los que han vuelto con un ex.',
      'Toman los que han tenido una cita a ciegas.',
      'Toman los que han coqueteado hoy.',
      'Toman los que han tenido algo con alguien del trabajo o de la universidad.',
      'Toman los que han borrado un chat para que no lo vean.',
      'Toman los que han tenido dos ligues la misma semana.',
      'Toman los que alguna vez se enamoraron de un amigo.',
      'Toman los que están solteros y con ganas. Doble.',
      'Toma el que haya tenido la última cita.',
      'Toman los que han dicho "fue solo un beso".',
      'Toman los que tienen chats que su pareja no puede ver.',
      'Toman los que han tenido algo en un carro.',
      'Toman los que piensan que alguien de aquí está guapo o guapa.'
    ],
    papa: [
      'Frases para ligar',
      'Apodos cariñosos de pareja',
      'Excusas para quedarse a dormir',
      'Lugares para una cita atrevida',
      'Canciones para un momento romántico',
      'Palabras con doble sentido',
      'Señales de que le gustas a alguien',
      'Cosas que no se le dicen a un ex',
      'Apps para ligar',
      'Cosas que se hacen en una primera cita',
      'Partes del cuerpo que te parecen atractivas',
      'Excusas para no contestar a tu ex'
    ],
    regla: [
      'Quien diga el nombre de su ex, toma doble.',
      'Cada vez que alguien diga "amor", todos toman.',
      'Hay que hablar con voz sensual.',
      'Antes de tomar hay que guiñarle el ojo a alguien.',
      'Quien se sonroje, toma.',
      'Cada brindis se dedica a un ex.',
      'Prohibido decir "beso". El que lo diga, toma.',
      'Quien mire mucho rato a alguien, toma. El grupo decide.',
      'Cada vez que alguien coquetee, toman los dos.',
      'Hay que decir un piropo antes de cada trago.'
    ]
  };

  var KEY = 'tinkiplay_picante';
  function load() { try { return sessionStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function save(v) { try { sessionStorage.setItem(KEY, v ? '1' : '0'); } catch (e) {} }

  var on = load();

  window.TinkiPicante = {
    isOn: function () { return on; },
    extra: function (name) { return on ? (PACKS[name] || []) : []; }
  };

  function $(id) { return document.getElementById(id); }

  function render() {
    var row = $('mode-picante');
    if (row) row.setAttribute('aria-checked', on ? 'true' : 'false');
    var fire = $('btn-fueguito');
    if (fire) {
      fire.setAttribute('aria-pressed', on ? 'true' : 'false');
      fire.title = on ? 'Apagar modo picante' : 'Modo picante';
    }
    document.body.classList.toggle('picante-on', on);
  }

  function set(v) {
    on = v;
    save(v);
    render();
    document.dispatchEvent(new CustomEvent('tinki:picante', { detail: on }));
  }

  // Encendido: siempre pide confirmar +18. Apagado: al toque.
  var opener = null;
  function closeModal() {
    $('pic-modal').classList.add('hidden');
    if (opener && opener.focus) opener.focus();
    opener = null;
  }
  function request(from) {
    if (on) { set(false); return; }
    opener = from || null;
    $('pic-modal').classList.remove('hidden');
    $('btn-pic-cancel').focus();
  }

  document.addEventListener('DOMContentLoaded', function () {
    var modal = $('pic-modal');
    $('mode-picante').addEventListener('click', function () { request(this); });
    var fire = $('btn-fueguito');
    if (fire) fire.addEventListener('click', function () { request(this); });
    $('btn-pic-cancel').addEventListener('click', closeModal);
    $('btn-pic-ok').addEventListener('click', function () { closeModal(); set(true); });
    modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
    modal.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });
    render();
  });
})();
