// ?concept - концепт v2 на готовом фоне, иначе основная игра
if (new URLSearchParams(location.search).has('concept')) import('./concept2.js');
else import('./main.js');
