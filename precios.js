// ============================================================
// ¿Cuánto cuesta? · productos y precios referenciales
//
// Precios de Lima en soles, 2026. Son aproximados y cambian según la
// ciudad: edítalos aquí. [producto, precio, dibujo]
// Dibujos: plato, botella, vaso, gas, combi, saco, fruta, caja, pan
// ============================================================
var PRECIOS_ANIO = 2026;
var PRECIOS = [
  // Comida
  ['Pollo a la brasa entero con papas', 70, 'plato'],
  ['Cuarto de pollo a la brasa', 22, 'plato'],
  ['Menú del día en el mercado', 12, 'plato'],
  ['Ceviche en la carretilla', 12, 'plato'],
  ['Ceviche en un restaurante', 38, 'plato'],
  ['Arroz chaufa en el chifa del barrio', 16, 'plato'],
  ['Salchipapa en la calle', 8, 'plato'],
  ['Porción de anticuchos', 14, 'plato'],
  ['Porción de picarones', 8, 'plato'],
  ['Pan con chicharrón', 14, 'pan'],
  ['Hamburguesa de carretilla', 7, 'pan'],
  ['Emoliente en la esquina', 2, 'vaso'],
  // Tomar
  ['Cerveza grande en la bodega', 9, 'botella'],
  ['Cerveza personal en un bar', 14, 'botella'],
  ['Pisco sour en un restaurante', 28, 'vaso'],
  ['Botella de pisco de 750 ml', 45, 'botella'],
  ['Gaseosa personal de 500 ml', 3.5, 'botella'],
  ['Gaseosa de 3 litros', 13, 'botella'],
  ['Agua sin gas de 625 ml', 2, 'botella'],
  ['Chicha morada, vaso en el mercado', 3, 'vaso'],
  ['Bolsa de hielo de 3 kilos', 7, 'saco'],
  // Mercado y bodega
  ['Kilo de pollo', 11, 'saco'],
  ['Kilo de huevos', 7, 'caja'],
  ['Kilo de azúcar', 4, 'saco'],
  ['Kilo de arroz', 4.5, 'saco'],
  ['Kilo de papa amarilla', 5, 'saco'],
  ['Kilo de limón', 7, 'fruta'],
  ['Kilo de palta', 10, 'fruta'],
  ['Kilo de plátano de seda', 3.5, 'fruta'],
  ['Litro de aceite vegetal', 9, 'botella'],
  ['Tarro de leche evaporada', 4.2, 'caja'],
  ['Lata de atún', 6, 'caja'],
  ['Paquete de galletas de bodega', 1.2, 'caja'],
  ['Panetón de 900 gramos', 28, 'pan'],
  ['Diez panes franceses', 3, 'pan'],
  ['Rollo de papel higiénico', 1.5, 'caja'],
  ['Balón de gas de 10 kilos', 50, 'gas'],
  // Moverse y salir
  ['Pasaje corto en combi', 1.5, 'combi'],
  ['Pasaje en el Metro de Lima', 1.5, 'combi'],
  ['Carrera corta en mototaxi', 4, 'combi'],
  ['Pasaje en bus de Trujillo a Lima', 60, 'combi'],
  ['Entrada al cine un fin de semana', 22, 'caja'],
  ['Canchita grande en el cine', 24, 'caja'],
  ['Hora de cancha sintética', 80, 'caja'],
  ['Corte de pelo en la barbería', 20, 'caja'],
  ['Hora de cabina de internet', 2, 'caja']
];
