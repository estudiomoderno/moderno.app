/* Plantillas de seguimiento de obra del catálogo inicial de Moderno App. */
(function (root) {
  'use strict';

  const templates = [
    {
      id: "reforma-integral-de-vivienda",
      name: "Reforma integral de vivienda",
      description: "Redistribución, renovación de instalaciones y acabados de una vivienda existente.",
      chapters: [
        {
          name: "Replanteo y comprobaciones previas",
          items: [
            { t: "Contrastar las medidas de obra con los planos" },
            { t: "Marcar ejes, niveles y pasos de instalaciones" },
            { t: "Confirmar con los oficios las decisiones pendientes" },
          ],
        },
        {
          name: "Implantación, protecciones y seguridad de obra",
          items: [
            { t: "Proteger accesos, zonas comunes y acabados que se conservan" },
            { t: "Delimitar la zona de trabajo y organizar acopios" },
            { t: "Coordinar protecciones y medios auxiliares con los responsables" },
          ],
        },
        {
          name: "Desmontajes y recuperaciones",
          items: [
            { t: "Desmontar el mobiliario y los elementos previstos" },
            { t: "Identificar y almacenar las piezas que se van a reutilizar" },
            { t: "Coordinar la desconexión de las instalaciones afectadas" },
          ],
        },
        {
          name: "Demoliciones y levantados",
          items: [
            { t: "Marcar los elementos a retirar según proyecto" },
            { t: "Ejecutar las demoliciones previstas" },
            { t: "Levantar pavimentos y revestimientos afectados" },
          ],
        },
        {
          name: "Gestión de residuos",
          items: [
            { t: "Organizar la separación de residuos por tipo" },
            { t: "Retirar los residuos y despejar las zonas de trabajo" },
            { t: "Recopilar los justificantes de retirada" },
          ],
        },
        {
          name: "Albañilería y tabiquería",
          items: [
            { t: "Marcar la nueva distribución y los huecos de paso" },
            { t: "Ejecutar tabiques, recibidos y mochetas" },
            { t: "Comprobar aplomado y dimensiones de los huecos" },
          ],
        },
        {
          name: "Trasdosados y falsos techos",
          items: [
            { t: "Replantear trasdosados, techos, foseados y registros" },
            { t: "Montar perfilería y prever refuerzos para cargas" },
            { t: "Cerrar placas y tratar juntas tras revisar las instalaciones" },
          ],
        },
        {
          name: "Aislamiento térmico y acústico",
          items: [
            { t: "Revisar los soportes y los encuentros" },
            { t: "Colocar los aislamientos previstos" },
            { t: "Comprobar su continuidad antes del cierre" },
          ],
        },
        {
          name: "Impermeabilización de zonas húmedas",
          items: [
            { t: "Preparar soportes y encuentros en zonas húmedas" },
            { t: "Ejecutar la impermeabilización de las zonas previstas" },
            { t: "Verificar la estanqueidad antes de revestir" },
          ],
        },
        {
          name: "Fontanería y agua caliente sanitaria",
          items: [
            { t: "Replantear las tomas de agua fría y caliente" },
            { t: "Ejecutar tuberías, llaves de corte y conexiones" },
            { t: "Comprobar estanqueidad y funcionamiento" },
          ],
        },
        {
          name: "Electricidad y mecanismos",
          items: [
            { t: "Replantear enchufes, interruptores y tomas de equipos" },
            { t: "Ejecutar canalizaciones, cableado y cuadro según alcance" },
            { t: "Montar mecanismos y verificar los circuitos" },
          ],
        },
        {
          name: "Telecomunicaciones, audiovisuales y domótica",
          items: [
            { t: "Replantear puntos de datos, televisión y control" },
            { t: "Montar cableado y equipos previstos" },
            { t: "Configurar y probar las funciones instaladas" },
          ],
        },
        {
          name: "Climatización y calefacción",
          items: [
            { t: "Coordinar ubicación de equipos, emisores y pasos" },
            { t: "Instalar unidades y redes de distribución" },
            { t: "Poner en marcha y comprobar la regulación por zonas" },
          ],
        },
        {
          name: "Ventilación y extracción",
          items: [
            { t: "Replantear recorridos, rejillas y puntos de extracción" },
            { t: "Montar conductos y equipos previstos" },
            { t: "Comprobar extracción y ventilación en uso" },
          ],
        },
        {
          name: "Carpintería exterior y protección solar",
          items: [
            { t: "Medir huecos terminados y confirmar despieces" },
            { t: "Montar ventanas, balconeras y protecciones solares previstas" },
            { t: "Ajustar herrajes y revisar sellados perimetrales" },
          ],
        },
        {
          name: "Soleras, recrecidos y nivelación",
          items: [
            { t: "Comprobar cotas de paso y espesores del acabado" },
            { t: "Ejecutar recrecidos y regularizar soportes" },
            { t: "Revisar planeidad y pendientes antes de pavimentar" },
          ],
        },
        {
          name: "Alicatados y aplacados",
          items: [
            { t: "Replantear juntas, ejes y piezas singulares" },
            { t: "Colocar revestimientos de pared y remates" },
            { t: "Rejuntar y revisar encuentros y sellados" },
          ],
        },
        {
          name: "Pavimentos y rodapiés",
          items: [
            { t: "Aprobar el despiece y los encuentros entre materiales" },
            { t: "Colocar los pavimentos previstos" },
            { t: "Colocar rodapiés, perfiles y juntas de transición" },
          ],
        },
        {
          name: "Preparación de paramentos y pintura",
          items: [
            { t: "Reparar y preparar paredes y techos" },
            { t: "Validar muestras de color y acabado en obra" },
            { t: "Aplicar las manos previstas y revisar repasos" },
          ],
        },
        {
          name: "Carpintería interior",
          items: [
            { t: "Medir huecos y confirmar sentidos de apertura" },
            { t: "Montar puertas, cercos y tapajuntas" },
            { t: "Ajustar herrajes y comprobar holguras" },
          ],
        },
        {
          name: "Equipamiento de baños",
          items: [
            { t: "Montar plato de ducha o bañera si procede" },
            { t: "Instalar sanitarios, mueble de lavabo y grifería" },
            { t: "Colocar mampara y accesorios y comprobar su funcionamiento" },
          ],
        },
        {
          name: "Mobiliario de cocina",
          items: [
            { t: "Confirmar distribución, módulos y posición de los aparatos" },
            { t: "Montar y nivelar muebles altos, bajos y columnas" },
            { t: "Ajustar frentes, herrajes, zócalos y remates" },
          ],
        },
        {
          name: "Encimeras y frentes de cocina",
          items: [
            { t: "Tomar plantillas con el mobiliario colocado" },
            { t: "Comprobar cortes para fregadero y placa" },
            { t: "Colocar encimera y frentes y sellar encuentros" },
          ],
        },
        {
          name: "Electrodomésticos y conexiones de cocina",
          items: [
            { t: "Comprobar huecos, ventilaciones y tomas de los aparatos" },
            { t: "Montar electrodomésticos, fregadero y grifería" },
            { t: "Probar conexiones y funcionamiento de los equipos" },
          ],
        },
        {
          name: "Mobiliario a medida y armarios",
          items: [
            { t: "Tomar medidas definitivas y aprobar despieces" },
            { t: "Fabricar y montar armarios, vestidores o muebles especiales" },
            { t: "Ajustar puertas, cajones e iluminación integrada" },
          ],
        },
        {
          name: "Iluminación",
          items: [
            { t: "Marcar luminarias y líneas de luz según el plano" },
            { t: "Instalar luminarias, perfiles LED y equipos de regulación" },
            { t: "Probar encendidos y ajustar la orientación" },
          ],
        },
        {
          name: "Pruebas, puesta en marcha y documentación",
          items: [
            { t: "Coordinar las pruebas finales de los equipos instalados" },
            { t: "Recopilar manuales, garantías y documentación de entrega" },
            { t: "Explicar al cliente el uso y mantenimiento de los equipos" },
          ],
        },
        {
          name: "Repasos, limpieza y entrega",
          items: [
            { t: "Realizar la visita de repasos y anotar incidencias" },
            { t: "Resolver los repasos y comprobar su cierre" },
            { t: "Completar la limpieza final y formalizar la entrega" },
          ],
        },
      ],
    },
    {
      id: "reforma-de-bano",
      name: "Reforma de baño",
      description: "Renovación de un baño, desde los desmontajes hasta la comprobación de sanitarios y mampara.",
      chapters: [
        {
          name: "Replanteo y comprobaciones previas",
          items: [
            { t: "Contrastar las medidas de obra con los planos" },
            { t: "Marcar ejes, niveles y pasos de instalaciones" },
            { t: "Confirmar con los oficios las decisiones pendientes" },
          ],
        },
        {
          name: "Implantación, protecciones y seguridad de obra",
          items: [
            { t: "Proteger accesos, zonas comunes y acabados que se conservan" },
          ],
        },
        {
          name: "Desmontajes y recuperaciones",
          items: [
            { t: "Desmontar el mobiliario y los elementos previstos" },
            { t: "Identificar y almacenar las piezas que se van a reutilizar" },
            { t: "Coordinar la desconexión de las instalaciones afectadas" },
          ],
        },
        {
          name: "Demoliciones y levantados",
          items: [
            { t: "Marcar los elementos a retirar según proyecto" },
            { t: "Ejecutar las demoliciones previstas" },
            { t: "Levantar pavimentos y revestimientos afectados" },
          ],
        },
        {
          name: "Gestión de residuos",
          items: [
            { t: "Organizar la separación de residuos por tipo" },
            { t: "Retirar los residuos y despejar las zonas de trabajo" },
            { t: "Recopilar los justificantes de retirada" },
          ],
        },
        {
          name: "Red de saneamiento y drenaje",
          items: [
            { t: "Adaptar y probar los desagües de los aparatos sanitarios" },
          ],
        },
        {
          name: "Fontanería y agua caliente sanitaria",
          items: [
            { t: "Replantear las tomas de agua fría y caliente" },
            { t: "Ejecutar tuberías, llaves de corte y conexiones" },
            { t: "Comprobar estanqueidad y funcionamiento" },
          ],
        },
        {
          name: "Electricidad y mecanismos",
          items: [
            { t: "Replantear enchufes, interruptores y tomas de equipos" },
            { t: "Montar mecanismos y verificar los circuitos" },
          ],
        },
        {
          name: "Ventilación y extracción",
          items: [
            { t: "Replantear recorridos, rejillas y puntos de extracción" },
            { t: "Comprobar extracción y ventilación en uso" },
          ],
        },
        {
          name: "Soleras, recrecidos y nivelación",
          items: [
            { t: "Comprobar cotas de paso y espesores del acabado" },
            { t: "Ejecutar recrecidos y regularizar soportes" },
            { t: "Revisar planeidad y pendientes antes de pavimentar" },
          ],
        },
        {
          name: "Impermeabilización de zonas húmedas",
          items: [
            { t: "Preparar soportes y encuentros en zonas húmedas" },
            { t: "Ejecutar la impermeabilización de las zonas previstas" },
            { t: "Verificar la estanqueidad antes de revestir" },
          ],
        },
        {
          name: "Alicatados y aplacados",
          items: [
            { t: "Replantear juntas, ejes y piezas singulares" },
            { t: "Colocar revestimientos de pared y remates" },
            { t: "Rejuntar y revisar encuentros y sellados" },
          ],
        },
        {
          name: "Pavimentos y rodapiés",
          items: [
            { t: "Aprobar el despiece y los encuentros entre materiales" },
            { t: "Colocar los pavimentos previstos" },
          ],
        },
        {
          name: "Preparación de paramentos y pintura",
          items: [
            { t: "Reparar y preparar paredes y techos" },
            { t: "Aplicar las manos previstas y revisar repasos" },
          ],
        },
        {
          name: "Equipamiento de baños",
          items: [
            { t: "Montar plato de ducha o bañera si procede" },
            { t: "Instalar sanitarios, mueble de lavabo y grifería" },
            { t: "Colocar mampara y accesorios y comprobar su funcionamiento" },
          ],
        },
        {
          name: "Vidriería y espejos",
          items: [
            { t: "Medir y colocar el espejo del lavabo" },
          ],
        },
        {
          name: "Iluminación",
          items: [
            { t: "Instalar luminarias, perfiles LED y equipos de regulación" },
            { t: "Probar encendidos y ajustar la orientación" },
          ],
        },
        {
          name: "Pruebas, puesta en marcha y documentación",
          items: [
            { t: "Coordinar las pruebas finales de los equipos instalados" },
            { t: "Recopilar manuales, garantías y documentación de entrega" },
          ],
        },
        {
          name: "Repasos, limpieza y entrega",
          items: [
            { t: "Realizar la visita de repasos y anotar incidencias" },
            { t: "Resolver los repasos y comprobar su cierre" },
            { t: "Completar la limpieza final y formalizar la entrega" },
          ],
        },
      ],
    },
    {
      id: "reforma-de-cocina",
      name: "Reforma de cocina",
      description: "Reforma de una cocina con muebles, encimera, electrodomésticos y conexiones.",
      chapters: [
        {
          name: "Replanteo y comprobaciones previas",
          items: [
            { t: "Contrastar las medidas de obra con los planos" },
            { t: "Marcar ejes, niveles y pasos de instalaciones" },
            { t: "Confirmar con los oficios las decisiones pendientes" },
          ],
        },
        {
          name: "Implantación, protecciones y seguridad de obra",
          items: [
            { t: "Proteger accesos, zonas comunes y acabados que se conservan" },
          ],
        },
        {
          name: "Desmontajes y recuperaciones",
          items: [
            { t: "Desmontar el mobiliario y los elementos previstos" },
            { t: "Identificar y almacenar las piezas que se van a reutilizar" },
            { t: "Coordinar la desconexión de las instalaciones afectadas" },
          ],
        },
        {
          name: "Demoliciones y levantados",
          items: [
            { t: "Marcar los elementos a retirar según proyecto" },
            { t: "Ejecutar las demoliciones previstas" },
            { t: "Levantar pavimentos y revestimientos afectados" },
          ],
        },
        {
          name: "Gestión de residuos",
          items: [
            { t: "Organizar la separación de residuos por tipo" },
            { t: "Retirar los residuos y despejar las zonas de trabajo" },
            { t: "Recopilar los justificantes de retirada" },
          ],
        },
        {
          name: "Fontanería y agua caliente sanitaria",
          items: [
            { t: "Replantear las tomas de agua fría y caliente" },
            { t: "Ejecutar tuberías, llaves de corte y conexiones" },
            { t: "Comprobar estanqueidad y funcionamiento" },
          ],
        },
        {
          name: "Electricidad y mecanismos",
          items: [
            { t: "Replantear enchufes, interruptores y tomas de equipos" },
            { t: "Ejecutar canalizaciones, cableado y cuadro según alcance" },
            { t: "Montar mecanismos y verificar los circuitos" },
          ],
        },
        {
          name: "Ventilación y extracción",
          items: [
            { t: "Replantear recorridos, rejillas y puntos de extracción" },
            { t: "Montar conductos y equipos previstos" },
            { t: "Comprobar extracción y ventilación en uso" },
          ],
        },
        {
          name: "Soleras, recrecidos y nivelación",
          items: [
            { t: "Comprobar cotas de paso y espesores del acabado" },
            { t: "Ejecutar recrecidos y regularizar soportes" },
            { t: "Revisar planeidad y pendientes antes de pavimentar" },
          ],
        },
        {
          name: "Alicatados y aplacados",
          items: [
            { t: "Replantear juntas, ejes y piezas singulares" },
            { t: "Colocar revestimientos de pared y remates" },
            { t: "Rejuntar y revisar encuentros y sellados" },
          ],
        },
        {
          name: "Pavimentos y rodapiés",
          items: [
            { t: "Aprobar el despiece y los encuentros entre materiales" },
            { t: "Colocar los pavimentos previstos" },
            { t: "Colocar rodapiés, perfiles y juntas de transición" },
          ],
        },
        {
          name: "Preparación de paramentos y pintura",
          items: [
            { t: "Reparar y preparar paredes y techos" },
            { t: "Validar muestras de color y acabado en obra" },
            { t: "Aplicar las manos previstas y revisar repasos" },
          ],
        },
        {
          name: "Mobiliario de cocina",
          items: [
            { t: "Confirmar distribución, módulos y posición de los aparatos" },
            { t: "Montar y nivelar muebles altos, bajos y columnas" },
            { t: "Ajustar frentes, herrajes, zócalos y remates" },
          ],
        },
        {
          name: "Encimeras y frentes de cocina",
          items: [
            { t: "Tomar plantillas con el mobiliario colocado" },
            { t: "Comprobar cortes para fregadero y placa" },
            { t: "Colocar encimera y frentes y sellar encuentros" },
          ],
        },
        {
          name: "Electrodomésticos y conexiones de cocina",
          items: [
            { t: "Comprobar huecos, ventilaciones y tomas de los aparatos" },
            { t: "Montar electrodomésticos, fregadero y grifería" },
            { t: "Probar conexiones y funcionamiento de los equipos" },
          ],
        },
        {
          name: "Iluminación",
          items: [
            { t: "Marcar luminarias y líneas de luz según el plano" },
            { t: "Instalar luminarias, perfiles LED y equipos de regulación" },
            { t: "Probar encendidos y ajustar la orientación" },
          ],
        },
        {
          name: "Pruebas, puesta en marcha y documentación",
          items: [
            { t: "Coordinar las pruebas finales de los equipos instalados" },
            { t: "Recopilar manuales, garantías y documentación de entrega" },
            { t: "Explicar al cliente el uso y mantenimiento de los equipos" },
          ],
        },
        {
          name: "Repasos, limpieza y entrega",
          items: [
            { t: "Realizar la visita de repasos y anotar incidencias" },
            { t: "Resolver los repasos y comprobar su cierre" },
            { t: "Completar la limpieza final y formalizar la entrega" },
          ],
        },
      ],
    },
    {
      id: "vivienda-de-obra-nueva",
      name: "Vivienda de obra nueva",
      description: "Construcción de una vivienda, desde la implantación hasta la entrega.",
      chapters: [
        {
          name: "Replanteo y comprobaciones previas",
          items: [
            { t: "Contrastar las medidas de obra con los planos" },
            { t: "Marcar ejes, niveles y pasos de instalaciones" },
            { t: "Confirmar con los oficios las decisiones pendientes" },
          ],
        },
        {
          name: "Implantación, protecciones y seguridad de obra",
          items: [
            { t: "Proteger accesos, zonas comunes y acabados que se conservan" },
            { t: "Delimitar la zona de trabajo y organizar acopios" },
            { t: "Coordinar protecciones y medios auxiliares con los responsables" },
          ],
        },
        {
          name: "Movimiento de tierras",
          items: [
            { t: "Replantear excavaciones y cotas de referencia" },
            { t: "Ejecutar excavaciones y retirada de tierras" },
            { t: "Comprobar rellenos, compactaciones y cotas finales" },
          ],
        },
        {
          name: "Cimentación y muros de contención",
          items: [
            { t: "Comprobar el replanteo y los fondos de cimentación" },
            { t: "Ejecutar cimentaciones y elementos de contención según proyecto" },
            { t: "Registrar los controles antes de cubrir los elementos" },
          ],
        },
        {
          name: "Red de saneamiento y drenaje",
          items: [
            { t: "Replantear colectores, bajantes y registros" },
            { t: "Ejecutar las redes de evacuación y sus conexiones" },
            { t: "Comprobar desagües y accesos de registro" },
          ],
        },
        {
          name: "Estructura",
          items: [
            { t: "Replantear pilares, muros y huecos estructurales" },
            { t: "Ejecutar los elementos estructurales previstos" },
            { t: "Revisar niveles, huecos y controles de la estructura" },
          ],
        },
        {
          name: "Fachadas y cerramientos exteriores",
          items: [
            { t: "Replantear huecos y encuentros con la estructura" },
            { t: "Ejecutar o reparar los cerramientos exteriores" },
            { t: "Resolver vierteaguas, juntas y remates" },
          ],
        },
        {
          name: "Cubiertas y terrazas",
          items: [
            { t: "Replantear pendientes, encuentros y desagües" },
            { t: "Ejecutar la solución de cubierta y sus remates" },
            { t: "Verificar la evacuación de agua y la estanqueidad" },
          ],
        },
        {
          name: "Carpintería exterior y protección solar",
          items: [
            { t: "Medir huecos terminados y confirmar despieces" },
            { t: "Montar ventanas, balconeras y protecciones solares previstas" },
            { t: "Ajustar herrajes y revisar sellados perimetrales" },
          ],
        },
        {
          name: "Albañilería y tabiquería",
          items: [
            { t: "Marcar la nueva distribución y los huecos de paso" },
            { t: "Ejecutar tabiques, recibidos y mochetas" },
            { t: "Comprobar aplomado y dimensiones de los huecos" },
          ],
        },
        {
          name: "Aislamiento térmico y acústico",
          items: [
            { t: "Revisar los soportes y los encuentros" },
            { t: "Colocar los aislamientos previstos" },
            { t: "Comprobar su continuidad antes del cierre" },
          ],
        },
        {
          name: "Fontanería y agua caliente sanitaria",
          items: [
            { t: "Replantear las tomas de agua fría y caliente" },
            { t: "Ejecutar tuberías, llaves de corte y conexiones" },
            { t: "Comprobar estanqueidad y funcionamiento" },
          ],
        },
        {
          name: "Electricidad y mecanismos",
          items: [
            { t: "Replantear enchufes, interruptores y tomas de equipos" },
            { t: "Ejecutar canalizaciones, cableado y cuadro según alcance" },
            { t: "Montar mecanismos y verificar los circuitos" },
          ],
        },
        {
          name: "Telecomunicaciones, audiovisuales y domótica",
          items: [
            { t: "Replantear puntos de datos, televisión y control" },
            { t: "Montar cableado y equipos previstos" },
            { t: "Configurar y probar las funciones instaladas" },
          ],
        },
        {
          name: "Climatización y calefacción",
          items: [
            { t: "Coordinar ubicación de equipos, emisores y pasos" },
            { t: "Instalar unidades y redes de distribución" },
            { t: "Poner en marcha y comprobar la regulación por zonas" },
          ],
        },
        {
          name: "Ventilación y extracción",
          items: [
            { t: "Replantear recorridos, rejillas y puntos de extracción" },
            { t: "Montar conductos y equipos previstos" },
            { t: "Comprobar extracción y ventilación en uso" },
          ],
        },
        {
          name: "Trasdosados y falsos techos",
          items: [
            { t: "Replantear trasdosados, techos, foseados y registros" },
            { t: "Montar perfilería y prever refuerzos para cargas" },
            { t: "Cerrar placas y tratar juntas tras revisar las instalaciones" },
          ],
        },
        {
          name: "Soleras, recrecidos y nivelación",
          items: [
            { t: "Comprobar cotas de paso y espesores del acabado" },
            { t: "Ejecutar recrecidos y regularizar soportes" },
            { t: "Revisar planeidad y pendientes antes de pavimentar" },
          ],
        },
        {
          name: "Impermeabilización de zonas húmedas",
          items: [
            { t: "Preparar soportes y encuentros en zonas húmedas" },
            { t: "Ejecutar la impermeabilización de las zonas previstas" },
            { t: "Verificar la estanqueidad antes de revestir" },
          ],
        },
        {
          name: "Alicatados y aplacados",
          items: [
            { t: "Replantear juntas, ejes y piezas singulares" },
            { t: "Colocar revestimientos de pared y remates" },
            { t: "Rejuntar y revisar encuentros y sellados" },
          ],
        },
        {
          name: "Pavimentos y rodapiés",
          items: [
            { t: "Aprobar el despiece y los encuentros entre materiales" },
            { t: "Colocar los pavimentos previstos" },
            { t: "Colocar rodapiés, perfiles y juntas de transición" },
          ],
        },
        {
          name: "Preparación de paramentos y pintura",
          items: [
            { t: "Reparar y preparar paredes y techos" },
            { t: "Validar muestras de color y acabado en obra" },
            { t: "Aplicar las manos previstas y revisar repasos" },
          ],
        },
        {
          name: "Carpintería interior",
          items: [
            { t: "Medir huecos y confirmar sentidos de apertura" },
            { t: "Montar puertas, cercos y tapajuntas" },
            { t: "Ajustar herrajes y comprobar holguras" },
          ],
        },
        {
          name: "Cerrajería y escaleras",
          items: [
            { t: "Tomar medidas de escaleras, barandillas y pasamanos" },
            { t: "Montar los elementos metálicos previstos" },
            { t: "Revisar anclajes, uniones y acabados" },
          ],
        },
        {
          name: "Equipamiento de baños",
          items: [
            { t: "Montar plato de ducha o bañera si procede" },
            { t: "Instalar sanitarios, mueble de lavabo y grifería" },
            { t: "Colocar mampara y accesorios y comprobar su funcionamiento" },
          ],
        },
        {
          name: "Mobiliario de cocina",
          items: [
            { t: "Confirmar distribución, módulos y posición de los aparatos" },
            { t: "Montar y nivelar muebles altos, bajos y columnas" },
            { t: "Ajustar frentes, herrajes, zócalos y remates" },
          ],
        },
        {
          name: "Encimeras y frentes de cocina",
          items: [
            { t: "Tomar plantillas con el mobiliario colocado" },
            { t: "Comprobar cortes para fregadero y placa" },
            { t: "Colocar encimera y frentes y sellar encuentros" },
          ],
        },
        {
          name: "Electrodomésticos y conexiones de cocina",
          items: [
            { t: "Comprobar huecos, ventilaciones y tomas de los aparatos" },
            { t: "Montar electrodomésticos, fregadero y grifería" },
            { t: "Probar conexiones y funcionamiento de los equipos" },
          ],
        },
        {
          name: "Mobiliario a medida y armarios",
          items: [
            { t: "Tomar medidas definitivas y aprobar despieces" },
            { t: "Fabricar y montar armarios, vestidores o muebles especiales" },
            { t: "Ajustar puertas, cajones e iluminación integrada" },
          ],
        },
        {
          name: "Vidriería y espejos",
          items: [
            { t: "Medir los huecos y definir cantos y fijaciones" },
            { t: "Colocar paños de vidrio o espejos previstos" },
            { t: "Revisar alineación, sellados y remates" },
          ],
        },
        {
          name: "Iluminación",
          items: [
            { t: "Marcar luminarias y líneas de luz según el plano" },
            { t: "Instalar luminarias, perfiles LED y equipos de regulación" },
            { t: "Probar encendidos y ajustar la orientación" },
          ],
        },
        {
          name: "Pavimentación exterior y urbanización",
          items: [
            { t: "Replantear itinerarios, bordes y pendientes" },
            { t: "Ejecutar bases y pavimentos exteriores" },
            { t: "Revisar encuentros con umbrales, rejillas y sumideros" },
          ],
        },
        {
          name: "Gestión de residuos",
          items: [
            { t: "Organizar la separación de residuos por tipo" },
            { t: "Retirar los residuos y despejar las zonas de trabajo" },
            { t: "Recopilar los justificantes de retirada" },
          ],
        },
        {
          name: "Pruebas, puesta en marcha y documentación",
          items: [
            { t: "Coordinar las pruebas finales de los equipos instalados" },
            { t: "Recopilar manuales, garantías y documentación de entrega" },
            { t: "Explicar al cliente el uso y mantenimiento de los equipos" },
          ],
        },
        {
          name: "Repasos, limpieza y entrega",
          items: [
            { t: "Realizar la visita de repasos y anotar incidencias" },
            { t: "Resolver los repasos y comprobar su cierre" },
            { t: "Completar la limpieza final y formalizar la entrega" },
          ],
        },
      ],
    },
    {
      id: "adecuacion-de-local-comercial",
      name: "Adecuación de local comercial",
      description: "Acondicionamiento de un local, recorridos accesibles, instalaciones, mobiliario y rotulación.",
      chapters: [
        {
          name: "Replanteo y comprobaciones previas",
          items: [
            { t: "Contrastar las medidas de obra con los planos" },
            { t: "Marcar ejes, niveles y pasos de instalaciones" },
            { t: "Confirmar con los oficios las decisiones pendientes" },
          ],
        },
        {
          name: "Implantación, protecciones y seguridad de obra",
          items: [
            { t: "Proteger accesos, zonas comunes y acabados que se conservan" },
            { t: "Delimitar la zona de trabajo y organizar acopios" },
            { t: "Coordinar protecciones y medios auxiliares con los responsables" },
          ],
        },
        {
          name: "Desmontajes y recuperaciones",
          items: [
            { t: "Desmontar el mobiliario y los elementos previstos" },
            { t: "Identificar y almacenar las piezas que se van a reutilizar" },
            { t: "Coordinar la desconexión de las instalaciones afectadas" },
          ],
        },
        {
          name: "Demoliciones y levantados",
          items: [
            { t: "Marcar los elementos a retirar según proyecto" },
            { t: "Ejecutar las demoliciones previstas" },
            { t: "Levantar pavimentos y revestimientos afectados" },
          ],
        },
        {
          name: "Gestión de residuos",
          items: [
            { t: "Organizar la separación de residuos por tipo" },
            { t: "Retirar los residuos y despejar las zonas de trabajo" },
            { t: "Recopilar los justificantes de retirada" },
          ],
        },
        {
          name: "Accesibilidad y recorridos",
          items: [
            { t: "Revisar recorridos, anchos de paso y desniveles previstos" },
            { t: "Ejecutar las adaptaciones de acceso y uso definidas" },
            { t: "Contrastar la ejecución con el proyecto" },
          ],
        },
        {
          name: "Albañilería y tabiquería",
          items: [
            { t: "Marcar la nueva distribución y los huecos de paso" },
            { t: "Ejecutar tabiques, recibidos y mochetas" },
            { t: "Comprobar aplomado y dimensiones de los huecos" },
          ],
        },
        {
          name: "Aislamiento térmico y acústico",
          items: [
            { t: "Revisar los soportes y los encuentros" },
            { t: "Colocar los aislamientos previstos" },
            { t: "Comprobar su continuidad antes del cierre" },
          ],
        },
        {
          name: "Fontanería y agua caliente sanitaria",
          items: [
            { t: "Replantear las tomas de agua fría y caliente" },
            { t: "Ejecutar tuberías, llaves de corte y conexiones" },
            { t: "Comprobar estanqueidad y funcionamiento" },
          ],
        },
        {
          name: "Electricidad y mecanismos",
          items: [
            { t: "Replantear enchufes, interruptores y tomas de equipos" },
            { t: "Ejecutar canalizaciones, cableado y cuadro según alcance" },
            { t: "Montar mecanismos y verificar los circuitos" },
          ],
        },
        {
          name: "Telecomunicaciones, audiovisuales y domótica",
          items: [
            { t: "Replantear puntos de datos, televisión y control" },
            { t: "Montar cableado y equipos previstos" },
            { t: "Configurar y probar las funciones instaladas" },
          ],
        },
        {
          name: "Climatización y calefacción",
          items: [
            { t: "Coordinar ubicación de equipos, emisores y pasos" },
            { t: "Instalar unidades y redes de distribución" },
            { t: "Poner en marcha y comprobar la regulación por zonas" },
          ],
        },
        {
          name: "Ventilación y extracción",
          items: [
            { t: "Replantear recorridos, rejillas y puntos de extracción" },
            { t: "Montar conductos y equipos previstos" },
            { t: "Comprobar extracción y ventilación en uso" },
          ],
        },
        {
          name: "Protección contra incendios y señalización",
          items: [
            { t: "Replantear los equipos y señales previstos en el proyecto" },
            { t: "Instalar o adaptar los elementos de protección" },
            { t: "Comprobar funcionamiento y recopilar la documentación" },
          ],
        },
        {
          name: "Trasdosados y falsos techos",
          items: [
            { t: "Replantear trasdosados, techos, foseados y registros" },
            { t: "Montar perfilería y prever refuerzos para cargas" },
            { t: "Cerrar placas y tratar juntas tras revisar las instalaciones" },
          ],
        },
        {
          name: "Impermeabilización de zonas húmedas",
          items: [
            { t: "Preparar soportes y encuentros en zonas húmedas" },
            { t: "Ejecutar la impermeabilización de las zonas previstas" },
            { t: "Verificar la estanqueidad antes de revestir" },
          ],
        },
        {
          name: "Soleras, recrecidos y nivelación",
          items: [
            { t: "Comprobar cotas de paso y espesores del acabado" },
            { t: "Ejecutar recrecidos y regularizar soportes" },
            { t: "Revisar planeidad y pendientes antes de pavimentar" },
          ],
        },
        {
          name: "Alicatados y aplacados",
          items: [
            { t: "Replantear juntas, ejes y piezas singulares" },
            { t: "Colocar revestimientos de pared y remates" },
            { t: "Rejuntar y revisar encuentros y sellados" },
          ],
        },
        {
          name: "Pavimentos y rodapiés",
          items: [
            { t: "Aprobar el despiece y los encuentros entre materiales" },
            { t: "Colocar los pavimentos previstos" },
            { t: "Colocar rodapiés, perfiles y juntas de transición" },
          ],
        },
        {
          name: "Preparación de paramentos y pintura",
          items: [
            { t: "Reparar y preparar paredes y techos" },
            { t: "Validar muestras de color y acabado en obra" },
            { t: "Aplicar las manos previstas y revisar repasos" },
          ],
        },
        {
          name: "Carpintería interior",
          items: [
            { t: "Medir huecos y confirmar sentidos de apertura" },
            { t: "Montar puertas, cercos y tapajuntas" },
            { t: "Ajustar herrajes y comprobar holguras" },
          ],
        },
        {
          name: "Equipamiento de baños",
          items: [
            { t: "Montar plato de ducha o bañera si procede" },
            { t: "Instalar sanitarios, mueble de lavabo y grifería" },
            { t: "Colocar mampara y accesorios y comprobar su funcionamiento" },
          ],
        },
        {
          name: "Mobiliario a medida y armarios",
          items: [
            { t: "Tomar medidas definitivas y aprobar despieces" },
            { t: "Fabricar y montar armarios, vestidores o muebles especiales" },
            { t: "Ajustar puertas, cajones e iluminación integrada" },
          ],
        },
        {
          name: "Vidriería y espejos",
          items: [
            { t: "Medir los huecos y definir cantos y fijaciones" },
            { t: "Colocar paños de vidrio o espejos previstos" },
            { t: "Revisar alineación, sellados y remates" },
          ],
        },
        {
          name: "Iluminación",
          items: [
            { t: "Marcar luminarias y líneas de luz según el plano" },
            { t: "Instalar luminarias, perfiles LED y equipos de regulación" },
            { t: "Probar encendidos y ajustar la orientación" },
          ],
        },
        {
          name: "Rotulación y gráfica del local",
          items: [
            { t: "Confirmar artes finales, medidas y soportes" },
            { t: "Instalar rótulos, vinilos y señalética comercial" },
            { t: "Revisar fijaciones, legibilidad e iluminación prevista" },
          ],
        },
        {
          name: "Mobiliario suelto y estilismo",
          items: [
            { t: "Comprobar entregas y estado de las piezas" },
            { t: "Montar y situar los muebles según el plano" },
            { t: "Colocar complementos y revisar el conjunto por estancia" },
          ],
        },
        {
          name: "Pruebas, puesta en marcha y documentación",
          items: [
            { t: "Coordinar las pruebas finales de los equipos instalados" },
            { t: "Recopilar manuales, garantías y documentación de entrega" },
            { t: "Explicar al cliente el uso y mantenimiento de los equipos" },
          ],
        },
        {
          name: "Repasos, limpieza y entrega",
          items: [
            { t: "Realizar la visita de repasos y anotar incidencias" },
            { t: "Resolver los repasos y comprobar su cierre" },
            { t: "Completar la limpieza final y formalizar la entrega" },
          ],
        },
      ],
    },
    {
      id: "amueblamiento-e-interiorismo",
      name: "Amueblamiento e interiorismo",
      description: "Montaje y coordinación de mobiliario, iluminación decorativa, textiles y estilismo.",
      chapters: [
        {
          name: "Replanteo y comprobaciones previas",
          items: [
            { t: "Contrastar las medidas de obra con los planos" },
            { t: "Confirmar con los oficios las decisiones pendientes" },
          ],
        },
        {
          name: "Implantación, protecciones y seguridad de obra",
          items: [
            { t: "Proteger accesos, zonas comunes y acabados que se conservan" },
            { t: "Delimitar la zona de trabajo y organizar acopios" },
          ],
        },
        {
          name: "Preparación de paramentos y pintura",
          items: [
            { t: "Reparar y preparar paredes y techos" },
            { t: "Validar muestras de color y acabado en obra" },
            { t: "Aplicar las manos previstas y revisar repasos" },
          ],
        },
        {
          name: "Mobiliario a medida y armarios",
          items: [
            { t: "Tomar medidas definitivas y aprobar despieces" },
            { t: "Fabricar y montar armarios, vestidores o muebles especiales" },
            { t: "Ajustar puertas, cajones e iluminación integrada" },
          ],
        },
        {
          name: "Vidriería y espejos",
          items: [
            { t: "Medir los huecos y definir cantos y fijaciones" },
            { t: "Colocar paños de vidrio o espejos previstos" },
            { t: "Revisar alineación, sellados y remates" },
          ],
        },
        {
          name: "Textiles y revestimientos decorativos",
          items: [
            { t: "Confirmar medidas, muestras y confección" },
            { t: "Instalar cortinas, estores o paneles textiles" },
            { t: "Colocar y revisar papeles pintados o murales previstos" },
          ],
        },
        {
          name: "Iluminación",
          items: [
            { t: "Instalar luminarias, perfiles LED y equipos de regulación" },
            { t: "Probar encendidos y ajustar la orientación" },
          ],
        },
        {
          name: "Mobiliario suelto y estilismo",
          items: [
            { t: "Comprobar entregas y estado de las piezas" },
            { t: "Montar y situar los muebles según el plano" },
            { t: "Colocar complementos y revisar el conjunto por estancia" },
          ],
        },
        {
          name: "Repasos, limpieza y entrega",
          items: [
            { t: "Realizar la visita de repasos y anotar incidencias" },
            { t: "Resolver los repasos y comprobar su cierre" },
            { t: "Completar la limpieza final y formalizar la entrega" },
          ],
        },
      ],
    },
    {
      id: "terrazas-patios-y-jardines",
      name: "Terrazas, patios y jardines",
      description: "Adecuación de un espacio exterior con drenaje, pavimentos, iluminación, riego y equipamiento.",
      chapters: [
        {
          name: "Replanteo y comprobaciones previas",
          items: [
            { t: "Contrastar las medidas de obra con los planos" },
            { t: "Marcar ejes, niveles y pasos de instalaciones" },
            { t: "Confirmar con los oficios las decisiones pendientes" },
          ],
        },
        {
          name: "Implantación, protecciones y seguridad de obra",
          items: [
            { t: "Delimitar la zona de trabajo y organizar acopios" },
            { t: "Coordinar protecciones y medios auxiliares con los responsables" },
            { t: "Proteger vegetación, accesos y elementos exteriores que se conservan" },
          ],
        },
        {
          name: "Desmontajes y recuperaciones",
          items: [
            { t: "Desmontar el mobiliario y los elementos previstos" },
            { t: "Identificar y almacenar las piezas que se van a reutilizar" },
          ],
        },
        {
          name: "Demoliciones y levantados",
          items: [
            { t: "Marcar los elementos a retirar según proyecto" },
            { t: "Levantar pavimentos y revestimientos afectados" },
          ],
        },
        {
          name: "Gestión de residuos",
          items: [
            { t: "Organizar la separación de residuos por tipo" },
            { t: "Retirar los residuos y despejar las zonas de trabajo" },
            { t: "Recopilar los justificantes de retirada" },
          ],
        },
        {
          name: "Red de saneamiento y drenaje",
          items: [
            { t: "Replantear colectores, bajantes y registros" },
            { t: "Ejecutar drenajes y comprobar la evacuación de agua en el exterior" },
          ],
        },
        {
          name: "Cubiertas y terrazas",
          items: [
            { t: "Replantear pendientes, encuentros y desagües" },
            { t: "Revisar la impermeabilización de la terraza y probar los sumideros" },
          ],
        },
        {
          name: "Pavimentación exterior y urbanización",
          items: [
            { t: "Replantear itinerarios, bordes y pendientes" },
            { t: "Ejecutar bases y pavimentos exteriores" },
            { t: "Revisar encuentros con umbrales, rejillas y sumideros" },
          ],
        },
        {
          name: "Electricidad y mecanismos",
          items: [
            { t: "Replantear enchufes, interruptores y tomas de equipos" },
            { t: "Montar mecanismos y verificar los circuitos" },
          ],
        },
        {
          name: "Iluminación",
          items: [
            { t: "Marcar luminarias y líneas de luz según el plano" },
            { t: "Instalar luminarias, perfiles LED y equipos de regulación" },
            { t: "Probar la iluminación nocturna de pasos y zonas de estancia" },
          ],
        },
        {
          name: "Pérgolas, vallados y equipamiento exterior",
          items: [
            { t: "Replantear apoyos y límites de montaje" },
            { t: "Instalar pérgolas, vallados o mobiliario exterior" },
            { t: "Revisar anclajes y protección de los acabados" },
          ],
        },
        {
          name: "Jardinería y riego",
          items: [
            { t: "Preparar las zonas de plantación y sus sustratos" },
            { t: "Instalar y probar los sectores de riego" },
            { t: "Plantar y ajustar el riego inicial" },
          ],
        },
        {
          name: "Pruebas, puesta en marcha y documentación",
          items: [
            { t: "Coordinar las pruebas finales de los equipos instalados" },
            { t: "Explicar al cliente el uso y mantenimiento de los equipos" },
          ],
        },
        {
          name: "Repasos, limpieza y entrega",
          items: [
            { t: "Realizar la visita de repasos y anotar incidencias" },
            { t: "Resolver los repasos y comprobar su cierre" },
            { t: "Completar la limpieza final y formalizar la entrega" },
          ],
        },
      ],
    },
    {
      id: "rehabilitacion-de-fachada-y-cubierta",
      name: "Rehabilitación de fachada y cubierta",
      description: "Actuaciones sobre la envolvente con reparación de cerramientos, aislamiento, huecos y cubierta.",
      chapters: [
        {
          name: "Replanteo y comprobaciones previas",
          items: [
            { t: "Contrastar las medidas de obra con los planos" },
            { t: "Marcar ejes, niveles y pasos de instalaciones" },
            { t: "Confirmar con los oficios las decisiones pendientes" },
          ],
        },
        {
          name: "Implantación, protecciones y seguridad de obra",
          items: [
            { t: "Proteger accesos, zonas comunes y acabados que se conservan" },
            { t: "Delimitar la zona de trabajo y organizar acopios" },
            { t: "Coordinar protecciones y medios auxiliares con los responsables" },
          ],
        },
        {
          name: "Desmontajes y recuperaciones",
          items: [
            { t: "Desmontar el mobiliario y los elementos previstos" },
            { t: "Identificar y almacenar las piezas que se van a reutilizar" },
          ],
        },
        {
          name: "Gestión de residuos",
          items: [
            { t: "Organizar la separación de residuos por tipo" },
            { t: "Retirar los residuos y despejar las zonas de trabajo" },
            { t: "Recopilar los justificantes de retirada" },
          ],
        },
        {
          name: "Refuerzos y consolidaciones",
          items: [
            { t: "Delimitar las intervenciones previstas en el proyecto técnico" },
            { t: "Coordinar la intervención con la dirección facultativa" },
            { t: "Registrar la revisión de los refuerzos ejecutados" },
          ],
        },
        {
          name: "Fachadas y cerramientos exteriores",
          items: [
            { t: "Replantear huecos y encuentros con la estructura" },
            { t: "Ejecutar o reparar los cerramientos exteriores" },
            { t: "Resolver vierteaguas, juntas y remates" },
          ],
        },
        {
          name: "Cubiertas y terrazas",
          items: [
            { t: "Replantear pendientes, encuentros y desagües" },
            { t: "Ejecutar la solución de cubierta y sus remates" },
            { t: "Verificar la evacuación de agua y la estanqueidad" },
          ],
        },
        {
          name: "Aislamiento térmico y acústico",
          items: [
            { t: "Revisar los soportes y los encuentros" },
            { t: "Colocar los aislamientos previstos" },
            { t: "Comprobar su continuidad antes del cierre" },
          ],
        },
        {
          name: "Carpintería exterior y protección solar",
          items: [
            { t: "Medir huecos terminados y confirmar despieces" },
            { t: "Montar ventanas, balconeras y protecciones solares previstas" },
            { t: "Ajustar herrajes y revisar sellados perimetrales" },
          ],
        },
        {
          name: "Cerrajería y escaleras",
          items: [
            { t: "Montar los elementos metálicos previstos" },
            { t: "Revisar anclajes, uniones y acabados" },
          ],
        },
        {
          name: "Preparación de paramentos y pintura",
          items: [
            { t: "Validar muestras de color y acabado en obra" },
            { t: "Preparar y acabar los revestimientos exteriores previstos" },
          ],
        },
        {
          name: "Pruebas, puesta en marcha y documentación",
          items: [
            { t: "Recopilar manuales, garantías y documentación de entrega" },
          ],
        },
        {
          name: "Repasos, limpieza y entrega",
          items: [
            { t: "Realizar la visita de repasos y anotar incidencias" },
            { t: "Resolver los repasos y comprobar su cierre" },
            { t: "Completar la limpieza final y formalizar la entrega" },
          ],
        },
      ],
    },
  ];

  const api = { templates };
  root.ModernoProjectWorkCatalog = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
