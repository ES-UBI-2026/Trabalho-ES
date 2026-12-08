-- Corre só na primeira vez que o contentor arranca (com o volume vazio).
-- Cria a base dos testes (TEST_DATABASE_URL), separada da de desenvolvimento (roadflow_db),
-- para os testes não se misturarem com os dados da demonstração (I-23).
-- Num contentor que já existia: docker exec roadflow_db createdb -U roadflow_user roadflow_test
CREATE DATABASE roadflow_test OWNER roadflow_user;
