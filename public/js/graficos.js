function gerarGraficos() {
  db.collection("pedidos").get().then(snapshot => {
    const pedidosPorData = {};
    const produtos = {};

    snapshot.forEach(doc => {
      const p = doc.data();
      const dataStr = new Date(p.data.toDate()).toLocaleDateString();
      pedidosPorData[dataStr] = (pedidosPorData[dataStr] || 0) + 1;
      produtos[p.produto] = (produtos[p.produto] || 0) + 1;
    });

    const ctx1 = document.getElementById("grafico-pedidos-dia").getContext("2d");
    new Chart(ctx1, {
      type: "bar",
      data: {
        labels: Object.keys(pedidosPorData),
        datasets: [{
          label: "Pedidos",
          data: Object.values(pedidosPorData),
          backgroundColor: "rgba(34,197,94,0.7)"
        }]
      }
    });

    const ctx2 = document.getElementById("grafico-produtos").getContext("2d");
    new Chart(ctx2, {
      type: "pie",
      data: {
        labels: Object.keys(produtos),
        datasets: [{
          label: "Produtos",
          data: Object.values(produtos),
          backgroundColor: [
            "#60A5FA", "#FBBF24", "#F87171", "#34D399", "#A78BFA"
          ]
        }]
      }
    });
  });
}